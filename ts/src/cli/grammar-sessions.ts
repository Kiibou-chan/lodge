import { flag, option, positional, type VerbGroup, verb } from "./verbs.ts";

export type SessionCommand = { readonly kind: "session" } & (
  | { readonly verb: "start"; readonly task: string; readonly agent: string }
  | { readonly verb: "steps"; readonly session: string | null; readonly file: string }
  | { readonly verb: "status"; readonly session: string | null; readonly status: string }
  | { readonly verb: "heartbeat" | "end" | "show"; readonly session: string | null }
  | {
      readonly verb: "usage";
      readonly session: string | null;
      readonly claudeSession: string | null;
      readonly file: string | null;
    }
  | { readonly verb: "list"; readonly task: string | null }
);
const SESSION =
  "--session SESSION     the session, r- and six characters; the default is LODGE_SESSION";
const REPORTED = "what the session reports is shown as reported; lodge checks none of it";
export const SESSIONS: VerbGroup<SessionCommand> = {
  summary: "agent sessions on a task: a person starts one, the session reports on itself",
  verbs: {
    start: verb(
      "session",
      "start [-h] TASK AGENT",
      "record a session of AGENT on TASK and print its token once; a person's act",
      [positional("task", "TASK"), positional("agent", "AGENT")],
      [
        "TASK                  the task's ID, k- and six characters",
        "AGENT                 the agent that works the session, such as claude-code",
      ],
    ),
    steps: verb(
      "session",
      "steps [-h] [--session SESSION] FILE",
      "report the session's steps, one a line in FILE: the state, a space, then the text",
      [positional("file", "FILE"), option("session", "SESSION")],
      ["FILE                  the steps", SESSION, REPORTED],
    ),
    status: verb(
      "session",
      "status [-h] [--session SESSION] STATUS",
      "report where the session stands",
      [positional("status", "STATUS"), option("session", "SESSION")],
      ["STATUS                one line of free text", SESSION, REPORTED],
    ),
    heartbeat: verb(
      "session",
      "heartbeat [-h] [--session SESSION]",
      "report that the session is alive; at most one a minute is recorded",
      [option("session", "SESSION")],
      [SESSION],
    ),
    usage: verb(
      "session",
      "usage [-h] [--session SESSION] [--claude-session ID] [--unknown] [FILE]",
      "report the session's token usage, read from FILE as counts by model, or unknown",
      [
        positional("file", "FILE", false),
        option("session", "SESSION"),
        option("claude_session", "ID"),
        flag("unknown"),
      ],
      [
        "FILE                  a JSON object of input, output, cacheRead, and cacheWrite by model",
        SESSION,
        "--claude-session ID   the Claude Code session the usage is of; a later report replaces it",
        "--unknown             the usage is not known",
        REPORTED,
      ],
    ),
    end: verb(
      "session",
      "end [-h] [--session SESSION]",
      "end the session and revoke its token",
      [option("session", "SESSION")],
      [SESSION],
    ),
    show: verb(
      "session",
      "show [-h] [SESSION]",
      "show one session with what it reported",
      [positional("session", "SESSION", false)],
      ["SESSION               r- and six characters; the default is LODGE_SESSION"],
    ),
    list: verb(
      "session",
      "list [-h] [--task TASK]",
      "list the sessions of the project, or of one task",
      [option("task", "TASK")],
      ["--task TASK           only the sessions on this task"],
    ),
  },
  command(name, a) {
    const nullable = (key: string) => (a[key] ?? null) as string | null;
    const text = (key: string) => a[key] as string;
    const session = nullable("session");
    switch (name) {
      case "start":
        return { kind: "session", verb: name, task: text("task"), agent: text("agent") };
      case "steps":
        return { kind: "session", verb: name, session, file: text("file") };
      case "status":
        return { kind: "session", verb: name, session, status: text("status") };
      case "usage": {
        const file = nullable("file");
        if ((file === null) === !a["unknown"]) return "name a FILE or give --unknown";
        return {
          kind: "session",
          verb: name,
          session,
          claudeSession: nullable("claude_session"),
          file,
        };
      }
      case "list":
        return { kind: "session", verb: name, task: nullable("task") };
      default:
        return { kind: "session", verb: name as "heartbeat" | "end" | "show", session };
    }
  },
};
