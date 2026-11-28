import {
  type FromRunner,
  frame,
  isWorkItemId,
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
import { lodgeLine } from "./local-agent.ts";
import { endLine, refusalLine, startLine } from "./log.ts";
import { type LiveSession, Sessions } from "./sessions.ts";
import { available, type DaemonDeps, launch } from "./start.ts";

export type { CloudAgent, DaemonDeps } from "./start.ts";
export interface Daemon {
  // For the Lodge-Nonce header of the next connect.
  nonce(): string;
  connect(link: Link): LinkEvents;
  stopAll(): Promise<void>;
}
// The server's proof is wrong; it never receives the runner key.
const CLOSE_PROOF = 4002;
const CLOSE_PROTOCOL = 4003;
const CLOSE_QUIET = 4004;
// The server pings every 30 seconds.
const QUIET = 90_000;
// How long a session's last replies may still arrive after its process exits.
const DRAIN = 1_000;
const REPLY_LIMIT = 256 * 1024;

interface Connection {
  readonly link: Link;
  readonly nonce: string;
  state: "challenge" | "welcome" | "ready" | "closed";
  quiet: () => void;
}
function bounded(text: string): string {
  const size = new TextEncoder().encode(text).length;
  return size <= REPLY_LIMIT
    ? text
    : `lodge: the session's reply of ${size} bytes is over the ${REPLY_LIMIT} a reply may carry, so it was not sent.`;
}
// The session of a start frame the parser refused, when it names a well-formed one.
function refusedStart(text: string, why: string): { session: string; reason: Refusal } | null {
  if (why.startsWith("frame:")) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  const fields = value as { type?: unknown; session?: unknown };
  if (fields.type !== "start" || typeof fields.session !== "string") return null;
  if (!isWorkItemId("r", fields.session)) return null;
  const reason: Refusal = why.startsWith("depth:")
    ? "depth"
    : why === "brief: over 1 MiB"
      ? "brief-too-long"
      : "malformed";
  return { session: fields.session, reason };
}
export function daemon(deps: DaemonDeps): Daemon {
  const { config, log, timers } = deps;
  const sessions = new Sessions(config.limit);
  const following = new Set<Promise<void>>();
  let nonce: string | null = null;
  let current: Connection | null = null;
  let starts: Promise<void> = Promise.resolve();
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
    conn.quiet = timers.after(QUIET, () => close(conn, CLOSE_QUIET, "no frame from the server"));
  };
  const agents = (): Record<string, string> => {
    const enabled: Record<string, string> = {};
    for (const kind of ["claude-code", "codex", "cloud"] as const) {
      const agent = available(deps, kind);
      if (typeof agent !== "string") enabled[kind] = agent.mode;
    }
    return enabled;
  };
  const follow = async (entry: LiveSession): Promise<void> => {
    const { session, task, agent } = entry;
    const pumped = (async () => {
      for await (const text of agent.replies())
        if (!send({ type: "reply", session, text: bounded(text) }))
          log(`reply of ${session} not sent: no link`);
    })().catch((error: unknown) => {
      log(`replies of ${session} failed: ${error instanceof Error ? error.name : "unknown"}`);
    });
    const code = await agent.exited;
    await new Promise<void>((resolve) => {
      const cancel = timers.after(DRAIN, resolve);
      void pumped.finally(() => {
        cancel();
        resolve();
      });
    });
    sessions.remove(session);
    log(endLine(session, task, code));
    send({ type: "exited", session, code });
  };
  const refuse = (conn: Connection, session: string, reason: Refusal, start: Start | null) => {
    log(refusalLine(session, reason, start));
    sendOn(conn, { type: "refused", session, reason });
  };
  const start = async (conn: Connection, message: Start): Promise<void> => {
    if (stopping) return refuse(conn, message.session, "limit", message);
    const answer = await launch(deps, sessions, message, () => ready(conn));
    if (answer === null) {
      log(`start ${message.session} dropped: the link closed while it was checked`);
      return;
    }
    if (answer.kind === "refused") return refuse(conn, message.session, answer.reason, message);
    const { live } = answer;
    if (live !== null) sessions.add(live);
    log(startLine(message, answer.folder));
    const sent = sendOn(conn, {
      type: "started",
      session: message.session,
      mode: message.mode,
      cloud: answer.cloud,
    });
    if (live === null) return;
    const followed = follow(live);
    following.add(followed);
    void followed.finally(() => following.delete(followed));
    if (!sent) {
      log(`started ${message.session} not sent: no link; session stopped`);
      void live.agent.stop();
    }
  };
  const say = (message: Extract<ToRunner, { type: "say" }>): void => {
    const { session, upTo } = message;
    const entry = sessions.get(session);
    if (message.cloud !== null) log(`say for ${session} dropped: no cloud follow-ups here`);
    else if (entry === undefined) log(`say for ${session} dropped: not live here`);
    else if (!sessions.deliver(session, upTo))
      log(`say for ${session} at ${upTo} dropped: already delivered`);
    else
      void entry.agent
        .say(`${lodgeLine(session, entry.task, "message")}\n${message.text}`)
        .then(() => send({ type: "relayed", session, upTo }));
  };
  const welcome = (conn: Connection, message: Extract<ToRunner, { type: "welcome" }>): void => {
    if (message.machine !== config.machine) {
      close(conn, CLOSE_PROTOCOL, "welcome for another machine");
      return;
    }
    conn.state = "ready";
    log("connected");
    for (const entry of sessions.all())
      if (!message.live.includes(entry.session)) {
        log(`stopping ${entry.session}: the server holds it ended`);
        void entry.agent.stop();
      }
  };
  const act = (conn: Connection, message: ToRunner): void => {
    if (message.type === "start") {
      starts = starts
        .then(() => start(conn, message))
        .catch((error: unknown) => {
          log(`start failed: ${error instanceof Error ? error.name : "unknown"}`);
        });
    } else if (message.type === "say") say(message);
    else if (message.type === "stop") {
      const entry = sessions.get(message.session);
      if (entry === undefined) log(`stop for ${message.session} dropped: not live here`);
      else void entry.agent.stop();
    } else if (message.type === "ping") sendOn(conn, { type: "pong" });
    else log(`dropped a ${message.type} frame after the handshake`);
  };
  const malformed = (conn: Connection, text: string, why: string): void => {
    if (conn.state !== "ready") close(conn, CLOSE_PROTOCOL, "malformed frame");
    else {
      const refused = refusedStart(text, why);
      if (refused === null) log("dropped a malformed frame");
      else refuse(conn, refused.session, refused.reason, null);
    }
  };
  const challenge = (conn: Connection, message: ToRunner): void => {
    if (message.type !== "challenge") close(conn, CLOSE_PROTOCOL, "no challenge first");
    else if (!sameText(message.proof, proof(serverKey(config.token), conn.nonce)))
      close(conn, CLOSE_PROOF, "the server's proof is wrong");
    else {
      conn.state = "welcome";
      conn.link.send(
        frame({
          type: "hello",
          version: deps.version,
          live: [...sessions.ids()],
          agents: agents(),
          key: runnerKey(config.token),
        }),
      );
    }
  };
  const receive = (conn: Connection, text: string): void => {
    if (conn.state === "closed") return;
    listen(conn);
    const parsed = parseToRunner(text);
    if (parsed.kind === "refused") malformed(conn, text, parsed.why);
    else if (conn.state === "challenge") challenge(conn, parsed.message);
    else if (conn.state === "ready") act(conn, parsed.message);
    else if (parsed.message.type !== "welcome")
      close(conn, CLOSE_PROTOCOL, "no welcome after hello");
    else welcome(conn, parsed.message);
  };
  return {
    nonce() {
      nonce = Buffer.from(deps.random(32)).toString("base64url");
      return nonce;
    },
    connect(link) {
      const conn: Connection = { link, nonce: nonce ?? "", state: "challenge", quiet: () => {} };
      const fresh = nonce !== null;
      nonce = null;
      if (current !== null) close(current, CLOSE_PROTOCOL, "a newer link");
      current = conn;
      if (!fresh) close(conn, CLOSE_PROTOCOL, "no fresh nonce");
      else listen(conn);
      return { message: (text) => receive(conn, text), closed: () => end(conn) };
    },
    async stopAll() {
      stopping = true;
      await starts;
      await Promise.all(sessions.all().map((entry) => entry.agent.stop()));
      await Promise.all([...following]);
    },
  };
}
