import {
  CLOSE,
  type FromRunner,
  frame,
  type Link,
  type LinkEvents,
  parseToRunner,
  proof,
  type Refusal,
  runnerKey,
  type Start,
  sameText,
  serverKey,
  type ToRunner,
} from "#core";
import { type CloudOutcome, cloudStarts } from "./cloud-start.ts";
import { bounded, boundReason, malformedReason, type Refused, utf8 } from "./frames.ts";
import { junkLog } from "./junk.ts";
import { lodgeLine } from "./local-agent.ts";
import { endLine, refusalLine, startLine } from "./log.ts";
import { type LiveSession, Sessions } from "./sessions.ts";
import { type DaemonDeps, enabledAgents, launch, ruleProblem } from "./start.ts";

export type { CloudAgent, DaemonDeps } from "./start.ts";
export interface Daemon {
  // For the Lodge-Nonce header of the next connect.
  nonce(): string;
  // `ready` runs once the link has proved itself and been welcomed.
  connect(link: Link, ready?: () => void): LinkEvents;
  stopAll(): Promise<void>;
}
// The server pings every 30 seconds.
const QUIET = 90_000;
// How long a session's last replies may still arrive after its process exits.
const DRAIN = 1_000;
// Starts waiting to be decided beyond the machine's limit.
const PENDING_MORE = 4;

interface Connection {
  readonly link: Link;
  readonly nonce: string;
  readonly ready: (() => void) | undefined;
  state: "challenge" | "welcome" | "ready" | "closed";
  quiet: () => void;
}
const name = (error: unknown): string => (error instanceof Error ? error.name : "unknown");
export function daemon(deps: DaemonDeps): Daemon {
  const { config, log, timers } = deps;
  const sessions = new Sessions(config.limit);
  const clouds = cloudStarts(deps, sessions);
  const junk = junkLog(timers, log);
  const following = new Set<Promise<void>>();
  let nonce: string | null = null;
  // The welcomed link.
  let current: Connection | null = null;
  let starts: Promise<void> = Promise.resolve();
  let pending = 0;
  let stopping = false;

  const ready = (conn: Connection): boolean => current === conn && conn.state === "ready";
  const sendOn = (conn: Connection | null, message: FromRunner): boolean =>
    conn !== null && ready(conn) && conn.link.send(frame(message));
  const send = (message: FromRunner): boolean => sendOn(current, message);
  const end = (conn: Connection): void => {
    if (conn.state === "closed") return;
    conn.state = "closed";
    conn.quiet();
    if (current === conn) current = null;
  };
  const close = (conn: Connection, code: number, reason: string): void => {
    if (conn.state === "closed") return;
    end(conn);
    log(`link closed: ${reason}`);
    conn.link.close(code, reason);
  };
  const listen = (conn: Connection): void => {
    conn.quiet();
    conn.quiet = timers.after(QUIET, () => close(conn, CLOSE.silent, "no frame from the server"));
  };
  // A frame nothing acts on; null logs no line of its own.
  const drop = (conn: Connection, line: string | null): void => {
    if (junk.drop(line)) close(conn, CLOSE.protocol, "too many junk frames");
  };
  // Resolves once the session's process group is empty or has had SIGKILL.
  const halt = (entry: LiveSession): Promise<void> =>
    entry.agent.stop().catch((error: unknown) => {
      log(`stop of ${entry.session} failed: ${name(error)}`);
    });
  const follow = async (entry: LiveSession): Promise<void> => {
    const { session, task, agent } = entry;
    const pumped = (async () => {
      for await (const text of agent.replies()) {
        sessions.replied(session);
        if (!send({ type: "reply", session, text: bounded(text) }))
          log(`reply of ${session} not sent: no link`);
      }
    })().catch((error: unknown) => {
      log(`replies of ${session} failed: ${name(error)}`);
    });
    const code = await agent.exited.catch((error: unknown) => {
      log(`session ${session} failed: ${name(error)}`);
      return null;
    });
    sessions.ending(session);
    const told = agent.reason().catch(() => null);
    await new Promise<void>((resolve) => {
      const cancel = timers.after(DRAIN, resolve);
      void Promise.all([pumped, told]).finally(() => {
        cancel();
        resolve();
      });
    });
    // The reason if it came within the drain: a settled promise wins a race against a value.
    const reason = await Promise.race([told, null]);
    sessions.remove(session);
    log(endLine(session, task, code, reason));
    send({ type: "exited", session, code, reason: boundReason(reason) });
    // Members may outlive the main process; following ends once the group is empty or killed.
    await halt(entry);
  };
  // Defined apart from `start`, so the start frame and its token are not kept while a session runs.
  const began = (conn: Connection, live: LiveSession, mode: string): void => {
    const sent = sendOn(conn, { type: "started", session: live.session, mode, cloud: null });
    const followed = follow(live).catch((error: unknown) => {
      log(`following ${live.session} failed: ${name(error)}`);
    });
    following.add(followed);
    void followed.finally(() => following.delete(followed));
    if (!sent || stopping) {
      log(`started ${live.session} not sent or the runner is stopping; session stopped`);
      void halt(live);
    }
  };
  const refuse = (conn: Connection, session: string, reason: Refusal, start: Start | null) => {
    log(refusalLine(session, reason, start));
    sendOn(conn, { type: "refused", session, reason });
  };
  const clouded = (conn: Connection, session: string, outcome: CloudOutcome): void => {
    if (outcome.kind === "refused") refuse(conn, session, outcome.reason, null);
    else if (!sendOn(conn, { type: "started", session, mode: "", cloud: outcome.cloud }))
      log(`cloud session ${session} started, server not told`);
  };
  const start = async (conn: Connection, message: Start): Promise<void> => {
    const answer = await launch(deps, sessions, message, () => ready(conn) && !stopping);
    if (answer === null) {
      if (stopping) refuse(conn, message.session, "limit", message);
      else log(`start ${message.session} dropped: the link closed while it was checked`);
    } else if (answer.kind === "refused") refuse(conn, message.session, answer.reason, message);
    else if (answer.kind === "cloud" && clouds.busy) refuse(conn, message.session, "busy", message);
    else {
      log(startLine(message, answer.folder));
      if (answer.kind === "started") began(conn, answer.live, answer.mode);
      else {
        const { session } = message;
        const { folder, executable, prompt } = answer;
        clouds.run({ session, folder, executable, prompt }, (o) => clouded(conn, session, o));
      }
    }
  };
  const queue = (conn: Connection, message: Start): void => {
    if (stopping || pending >= config.limit + PENDING_MORE) {
      refuse(conn, message.session, "limit", message);
      if (!stopping) drop(conn, null);
      return;
    }
    junk.good();
    pending++;
    starts = starts
      .then(() => start(conn, message))
      .catch((error: unknown) => log(`start failed: ${name(error)}`))
      .finally(() => {
        pending--;
      });
  };
  const say = (conn: Connection, message: Extract<ToRunner, { type: "say" }>): void => {
    const { session, upTo } = message;
    const entry = sessions.get(session);
    const taken =
      message.cloud !== null || entry === undefined
        ? "gone"
        : sessions.take(session, upTo, utf8(message.text));
    if (message.cloud !== null) drop(conn, `say for ${session} dropped: no cloud follow-ups here`);
    else if (taken === "gone" || entry === undefined)
      drop(conn, `say for ${session} dropped: not live here`);
    else if (taken === "over") {
      drop(conn, `say for ${session} at ${upTo} refused: busy`);
      send({ type: "declined", session, upTo });
    } else if (taken === "again") {
      junk.good();
      send({ type: "relayed", session, upTo });
    } else {
      junk.good();
      void entry.agent
        .say(`${lodgeLine(session, entry.task, "message")}\n${message.text}`)
        .then(() => send({ type: "relayed", session, upTo }))
        .catch((error: unknown) => {
          log(`say to ${session} failed: ${name(error)}; session stopped`);
          void halt(entry);
        });
    }
  };
  const welcome = (conn: Connection, message: Extract<ToRunner, { type: "welcome" }>): void => {
    if (message.machine !== config.machine) {
      close(conn, CLOSE.protocol, "welcome for another machine");
      return;
    }
    if (current !== null && current !== conn) close(current, CLOSE.replaced, "a newer link");
    current = conn;
    conn.state = "ready";
    junk.good();
    log("connected");
    conn.ready?.();
    for (const entry of sessions.all())
      if (!message.live.includes(entry.session)) {
        log(`stopping ${entry.session}: the server holds it ended`);
        void halt(entry);
      }
  };
  const act = (conn: Connection, message: ToRunner): void => {
    if (message.type === "start") queue(conn, message);
    else if (message.type === "say") say(conn, message);
    else if (message.type === "stop") {
      const entry = sessions.get(message.session);
      if (entry === undefined) drop(conn, `stop for ${message.session} dropped: not live here`);
      else {
        junk.good();
        void halt(entry);
      }
    } else if (message.type === "ping") {
      junk.good();
      sendOn(conn, { type: "pong" });
    } else drop(conn, `dropped a ${message.type} frame after the handshake`);
  };
  const malformed = (conn: Connection, parsed: Refused): void => {
    if (conn.state !== "ready") close(conn, CLOSE.protocol, "malformed frame");
    else if (parsed.type === "start" && parsed.session !== null) {
      refuse(conn, parsed.session, malformedReason(parsed), null);
      drop(conn, null);
    } else drop(conn, "dropped a malformed frame");
  };
  const challenge = (conn: Connection, message: ToRunner): void => {
    if (message.type !== "challenge") close(conn, CLOSE.protocol, "no challenge first");
    else if (!sameText(message.proof, proof(serverKey(config.token), conn.nonce)))
      close(conn, CLOSE.serverProof, "the server's proof is wrong");
    else {
      conn.state = "welcome";
      const problem = ruleProblem(deps);
      if (problem !== null && Object.hasOwn(config.agents, "claude-code"))
        log(`claude-code off: ${problem}`);
      conn.link.send(
        frame({
          type: "hello",
          version: deps.version,
          live: [...sessions.ids()],
          agents: enabledAgents(deps),
          key: runnerKey(config.token),
        }),
      );
    }
  };
  const receive = (conn: Connection, text: string): void => {
    if (conn.state === "closed") return;
    listen(conn);
    const parsed = parseToRunner(text);
    if (parsed.kind === "refused") malformed(conn, parsed);
    else if (conn.state === "challenge") challenge(conn, parsed.message);
    else if (conn.state === "ready") act(conn, parsed.message);
    else if (parsed.message.type !== "welcome")
      close(conn, CLOSE.protocol, "no welcome after hello");
    else welcome(conn, parsed.message);
  };
  return {
    nonce() {
      nonce = Buffer.from(deps.random(32)).toString("base64url");
      return nonce;
    },
    connect(link, onReady) {
      const conn: Connection = {
        link,
        nonce: nonce ?? "",
        ready: onReady,
        state: "challenge",
        quiet: () => {},
      };
      const fresh = nonce !== null;
      nonce = null;
      if (!fresh) close(conn, CLOSE.protocol, "no fresh nonce");
      else listen(conn);
      return { message: (text) => receive(conn, text), closed: () => end(conn) };
    },
    // A start still being decided spawns nothing once this begins, so the start chain is not
    // awaited; every session's group is empty or has had SIGKILL when this resolves.
    async stopAll() {
      stopping = true;
      const halted = Promise.all(sessions.all().map(halt));
      while (following.size > 0) await Promise.all([...following]);
      await halted;
    },
  };
}
