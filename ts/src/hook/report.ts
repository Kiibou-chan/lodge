import type { SessionReport } from "#app";
import { CLOUD_ID, replyBody, type Usage } from "#core";
import { totalUsage } from "./usage.ts";

export type Report = SessionReport;
// The token is null when none is set, as where a cloud environment adds the project token on the
// way out. Where a report goes is the sender's to decide, never the event's.
export type Send = (report: Report, token: string | null) => Promise<void>;
export interface Reporting {
  readonly env: Readonly<Record<string, string | undefined>>;
  // The main transcript and its subagents' transcripts, or null when they cannot all be read.
  readonly transcripts: (path: string) => Promise<readonly string[] | null>;
  readonly send: Send;
}

// The variable a cloud session's environment sets, and its value there: the planner's recollection,
// unverified until a real cloud session shows it (K5).
export const CLOUD_MARKER = "CLAUDE_CODE_REMOTE";
// Whether the hook runs in a cloud session; anything but the marker's exact value is not one.
export function isCloudSession(env: Readonly<Record<string, string | undefined>>): boolean {
  return env[CLOUD_MARKER] === "true";
}
// SessionEnd reasons after which Claude Code goes on in the same process, so the session goes on.
const CONTINUING = ["clear", "resume"];

function mapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}
async function usageOf(path: string | null, reporting: Reporting): Promise<Usage | "unknown"> {
  if (path === null) return "unknown";
  try {
    const transcripts = await reporting.transcripts(path);
    if (transcripts === null) return "unknown";
    const usage = totalUsage(transcripts);
    return Object.keys(usage).length ? usage : "unknown";
  } catch {
    return "unknown";
  }
}
// A hook with no lodge session reports only at a stop of a session whose ID is a cloud ID: its
// usage, and its last message only where the marker says it is a cloud session, so a session on
// her own machine never ships what it said.
async function reportCloud(
  payload: Record<string, unknown>,
  reporting: Reporting,
  send: (value: Report) => Promise<void>,
): Promise<void> {
  // That a cloud session's Stop payload names the View line's ID and carries
  // `last_assistant_message` is unverified until a real cloud session shows it (K6).
  const claudeSession = text(payload["session_id"]);
  if (payload["hook_event_name"] !== "Stop" || claudeSession === null) return;
  if (!CLOUD_ID.test(claudeSession)) return;
  const last = text(payload["last_assistant_message"]);
  if (last !== null && isCloudSession(reporting.env))
    await send({ kind: "reply", claudeSession, text: replyBody(last) });
  const usage = await usageOf(text(payload["transcript_path"]), reporting);
  await send({ kind: "usage", session: null, claudeSession, usage });
}
export async function report(payload: unknown, reporting: Reporting): Promise<void> {
  const session = text(reporting.env["LODGE_SESSION"]);
  const token = text(reporting.env["LODGE_TOKEN"]);
  if (!mapping(payload)) return;
  const send = async (value: Report) => {
    try {
      await reporting.send(value, token);
    } catch {
      return;
    }
  };
  if (session === null) return reportCloud(payload, reporting, send);
  const claudeSession = text(payload["session_id"]);
  const usage = async () => {
    const usage = await usageOf(text(payload["transcript_path"]), reporting);
    await send({ kind: "usage", session, claudeSession, usage });
  };
  const event = payload["hook_event_name"];
  if (event === "PostToolUse") {
    await send({ kind: "heartbeat", session });
  } else if (event === "Stop") {
    await send({ kind: "status", session, status: "stopped" });
    await usage();
  } else if (event === "SessionEnd") {
    await usage();
    if (!CONTINUING.includes(String(payload["reason"])))
      await send({ kind: "end", session, claudeSession });
  }
}
