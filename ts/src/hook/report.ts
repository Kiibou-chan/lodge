import type { Usage } from "#app";
import { totalUsage } from "./usage.ts";

export type Report =
  | { readonly kind: "heartbeat"; readonly session: string }
  | { readonly kind: "status"; readonly session: string; readonly status: "stopped" }
  | {
      readonly kind: "usage";
      readonly session: string;
      readonly claudeSession: string | null;
      readonly usage: Usage | "unknown";
    };
export type Send = (report: Report, token: string) => Promise<void>;
export interface Reporting {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly transcript: (path: string) => Promise<string | null>;
  readonly send: Send;
}

function mapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}
async function quietly(send: Send, value: Report, token: string): Promise<void> {
  try {
    await send(value, token);
  } catch {
    return;
  }
}
async function usageOf(path: string | null, reporting: Reporting): Promise<Usage | "unknown"> {
  if (path === null) return "unknown";
  try {
    const transcript = await reporting.transcript(path);
    return transcript === null ? "unknown" : totalUsage(transcript);
  } catch {
    return "unknown";
  }
}
export async function report(payload: unknown, reporting: Reporting): Promise<void> {
  const session = text(reporting.env["LODGE_SESSION"]);
  const token = text(reporting.env["LODGE_TOKEN"]);
  if (session === null || token === null || !mapping(payload)) return;
  const event = payload["hook_event_name"];
  if (event === "PostToolUse") {
    await quietly(reporting.send, { kind: "heartbeat", session }, token);
  } else if (event === "Stop") {
    await quietly(reporting.send, { kind: "status", session, status: "stopped" }, token);
    const usage = await usageOf(text(payload["transcript_path"]), reporting);
    const claudeSession = text(payload["session_id"]);
    await quietly(reporting.send, { kind: "usage", session, claudeSession, usage }, token);
  }
}
