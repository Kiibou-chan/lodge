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
  | {
      readonly verb: "ask";
      readonly by: string;
      readonly options: string | null;
      readonly file: string;
    }
  | { readonly verb: "messages"; readonly after: number }
);
const SESSION =
  "--session SESSION     the session, r- and six characters; the default is LODGE_SESSION";
const REPORTED = "what the session reports is shown as reported; lodge checks none of it";
export const SESSIONS: VerbGroup<SessionCommand> = {
  summary: "agent sessions on a task: each is started, then reports on itself",
  verbs: {
    start: verb(
      "session",
      "start [-h] TASK AGENT",
      "record a session of AGENT on TASK and print its token once",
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
    ask: verb(
      "session",
      "ask [-h] --by BY [--options FILE] FILE",
      "ask a question on the session's task, as the session; its token names the session",
      [positional("file", "FILE"), option("by", "BY"), option("options", "FILE")],
      [
        "FILE                  the question",
        "--by BY               the session's role, such as planner",
        "--options FILE        the answers to choose from, one a line; at most 10",
      ],
    ),
    messages: verb(
      "session",
      "messages [-h] [--after CURSOR]",
      "print the answers to the session's questions; its token names the session",
      [option("after", "CURSOR")],
      ["--after CURSOR        only what came after CURSOR, the number the last call printed"],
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
      case "ask": {
        const by = nullable("by");
        if (by === null) return "the following arguments are required: --by";
        return {
          kind: "session",
          verb: name,
          by,
          options: nullable("options"),
          file: text("file"),
        };
      }
      case "messages": {
        const after = nullable("after") ?? "0";
        if (!/^\d{1,15}$/u.test(after)) return "argument --after: a whole number of at least 0";
        return { kind: "session", verb: name, after: Number(after) };
      }
      default:
        return { kind: "session", verb: name as "heartbeat" | "end" | "show", session };
    }
  },
};
