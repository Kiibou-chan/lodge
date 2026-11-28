import type { Accounts, MachineKeys } from "#app";
import {
  frame,
  isMachineId,
  keyCheck,
  type Link,
  type LinkEvents,
  parseFromRunner,
  proof,
  sameText,
  type Timers,
} from "#core";
import {
  closeLink,
  frameRefused,
  type LinkClose,
  REASONS,
  versionsDiffer,
} from "./runner-close.ts";
import type { Hub } from "./runner-hub.ts";
import type { SocketHandlers } from "./serve.ts";

export interface SocketData {
  readonly machine: string;
  readonly nonce: string;
}
export interface RunnerSocketDeps {
  readonly hub: Hub;
  readonly accounts: Pick<Accounts, "machineKeys" | "noteLinkReplaced" | "handshakeSecret">;
  readonly random: (bytes: number) => Uint8Array;
  readonly timers: Timers;
  readonly version: string;
  readonly log: (line: string) => void;
  // keyCheck; a test counts its calls.
  readonly check?: (runnerKeyHex: string) => string;
}
// 32 random bytes in base64url, without padding.
const NONCE = /^[A-Za-z0-9_-]{43}$/u;
const HELLO_MS = 10_000;
// Links open and not yet attached; one more is closed at once.
const WAITING = 32;
// Compared against on the path of an unknown or revoked machine, so that path checks a key too.
const NO_CHECK = "0".repeat(64);

// null (401, no body) only for a missing or malformed Lodge-Machine or Lodge-Nonce.
export function runnerUpgrade(request: Request): SocketData | null {
  const machine = request.headers.get("Lodge-Machine");
  const nonce = request.headers.get("Lodge-Nonce");
  return machine !== null && isMachineId(machine) && nonce !== null && NONCE.test(nonce)
    ? { machine, nonce }
    : null;
}

interface Connection {
  readonly link: Link;
  readonly stopHello: () => void;
  phase: "looking" | "challenged" | "attached" | "closed";
  found: { readonly label: string; readonly person: string; readonly keys: MachineKeys } | null;
  events: LinkEvents | null;
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function runnerSocket(deps: RunnerSocketDeps): SocketHandlers<SocketData> {
  let secret: Promise<string> | null = null;
  const kept = () => {
    secret ??= deps.accounts
      .handshakeSecret(() => hex(deps.random(32)))
      .catch((error: unknown) => {
        secret = null;
        throw error;
      });
    return secret;
  };
  const check = deps.check ?? keyCheck;
  const connections = new Map<SocketData, Connection>();
  let waiting = 0;
  const leave = (c: Connection, phase: "attached" | "closed") => {
    if (c.phase === "looking" || c.phase === "challenged") waiting--;
    c.phase = phase;
    c.stopHello();
  };
  const shut = (c: Connection, close: LinkClose) => {
    if (c.phase === "closed") return;
    leave(c, "closed");
    closeLink(c.link, close);
  };

  function hello(data: SocketData, c: Connection, text: string): void {
    const parsed = parseFromRunner(text);
    if (parsed.kind === "refused") {
      shut(c, frameRefused(parsed.why));
      return;
    }
    const message = parsed.message;
    if (message.type !== "hello") {
      shut(c, REASONS.helloFirst);
      return;
    }
    const known = c.found;
    const matches = sameText(check(message.key), known ? known.keys.check : NO_CHECK);
    if (!known || !matches) {
      shut(c, REASONS.unknown);
      return;
    }
    if (message.version !== deps.version) {
      shut(c, versionsDiffer(deps.version, message.version));
      return;
    }
    leave(c, "attached");
    const attached = deps.hub.attach(
      {
        id: data.machine,
        person: known.person,
        label: known.label,
        live: message.live.length,
        agents: message.agents,
      },
      c.link,
      async () => (await deps.accounts.machineKeys(data.machine)) !== null,
    );
    c.events = attached;
    if (attached.replaced)
      deps.accounts
        .noteLinkReplaced(data.machine)
        .catch(() =>
          deps.log(`runner ${data.machine}: writing the note of a replaced link failed`),
        );
    attached.message(text);
  }

  return {
    opened(data, link) {
      if (waiting >= WAITING) {
        closeLink(link, REASONS.busy);
        return;
      }
      waiting++;
      const c: Connection = {
        link,
        stopHello: deps.timers.after(HELLO_MS, () => shut(c, REASONS.noHello)),
        phase: "looking",
        found: null,
        events: null,
      };
      connections.set(data, c);
      Promise.all([deps.accounts.machineKeys(data.machine), kept()]).then(
        ([found, secret]) => {
          if (c.phase !== "looking") return;
          c.found = found && {
            label: found.machine.label,
            person: found.machine.person,
            keys: found.keys,
          };
          c.phase = "challenged";
          const answer = c.found
            ? proof(c.found.keys.server, data.nonce)
            : proof(secret, data.machine + data.nonce);
          if (!link.send(frame({ type: "challenge", proof: answer }))) shut(c, REASONS.notReading);
        },
        () => {
          deps.log("runner link: looking up the machine failed");
          shut(c, REASONS.failed);
        },
      );
    },
    message(data, text) {
      const c = connections.get(data);
      if (!c || c.phase === "closed") return;
      if (c.phase === "looking") return shut(c, REASONS.challengeFirst);
      if (c.phase === "challenged") return hello(data, c, text);
      c.events?.message(text);
    },
    stopping() {
      for (const c of connections.values()) {
        const attached = c.phase === "attached";
        shut(c, REASONS.stopping);
        if (attached) c.events?.closed(REASONS.stopping.code, REASONS.stopping.reason);
      }
    },
    timers: deps.timers,
    close(data, code, reason) {
      const c = connections.get(data);
      if (!c) return;
      connections.delete(data);
      if (c.phase === "closed") return;
      leave(c, "closed");
      c.events?.closed(code, reason);
    },
  };
}
