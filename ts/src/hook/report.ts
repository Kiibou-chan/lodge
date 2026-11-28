import type { SessionReport, Usage } from "#app";
import { totalUsage } from "./usage.ts";

export type Report = SessionReport;
// The token is null when none is set, as where a cloud environment adds the project token on the
// way out; cwd is the folder the event names, or null.
export type Send = (report: Report, token: string | null, cwd: string | null) => Promise<void>;
export interface Reporting {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly transcript: (path: string) => Promise<string | null>;
  readonly send: Send;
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
    const transcript = await reporting.transcript(path);
    if (transcript === null) return "unknown";
    const usage = totalUsage(transcript);
    return Object.keys(usage).length ? usage : "unknown";
  } catch {
    return "unknown";
  }
}
export async function report(payload: unknown, reporting: Reporting): Promise<void> {
  const session = text(reporting.env["LODGE_SESSION"]);
  const token = text(reporting.env["LODGE_TOKEN"]);
  if (session === null || !mapping(payload)) return;
  const cwd = text(payload["cwd"]);
  const send = async (value: Report) => {
    try {
      await reporting.send(value, token, cwd);
    } catch {
      return;
    }
  };
  const usage = async () => {
    const usage = await usageOf(text(payload["transcript_path"]), reporting);
    await send({ kind: "usage", session, claudeSession: text(payload["session_id"]), usage });
  };
  const event = payload["hook_event_name"];
  if (event === "PostToolUse") {
    await send({ kind: "heartbeat", session });
  } else if (event === "Stop") {
    await send({ kind: "status", session, status: "stopped" });
    await usage();
  } else if (event === "SessionEnd") {
    await usage();
    if (!CONTINUING.includes(String(payload["reason"]))) await send({ kind: "end", session });
  }
}
