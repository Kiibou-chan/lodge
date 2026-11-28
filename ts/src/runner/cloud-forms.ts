// Unverified: every form here is the plan's reading of Claude Code 2.1.312 (research of 2026-11-02),
// not yet checked against the real binary; the coordinator's check K5 confirms or corrects them here.
import { CLOUD_ARGUMENT_LIMIT, CLOUD_ID, encodeUtf8 } from "#core";
import { plain } from "./lines.ts";
import { Refused } from "./local-agent.ts";

const START = "--cloud=";
// `View: https://claude.ai/code/session_…?…`, after colour codes are stripped: the one host and
// path, the ID the path's last segment.
const VIEW = /^View:\s+https:\/\/claude\.ai\/code\/(session_[A-Za-z0-9]{1,64})(?:[?#]\S*)?$/u;
// The workspace trust question for a folder the CLI has not seen; its words were never recorded.
const TRUST = /\bdo you trust\b|\btrust (?:the files in )?this folder\b|\bone you trust\b/iu;

const bytes = (text: string): number => encodeUtf8(text).length;

// The whole prompt is one argument, so a leading `-` in it is never read as an option.
export function cloudStartArgs(prompt: string): readonly string[] {
  const argument = `${START}${prompt}`;
  if (bytes(argument) > CLOUD_ARGUMENT_LIMIT) throw new Refused("brief-too-long");
  return [argument];
}
// The text comes after the end of options.
export function cloudFollowUpArgs(cloud: string, text: string): readonly string[] {
  if (!CLOUD_ID.test(cloud)) throw new Error("a malformed cloud ID");
  if (bytes(text) > CLOUD_ARGUMENT_LIMIT) throw new Error("a follow-up over the argument limit");
  return ["-p", "--cloud", cloud, "--output-format", "json", "--", text];
}
export function cloudIdOf(line: string): string | null {
  const id = VIEW.exec(plain(line).trim())?.[1];
  return id !== undefined && CLOUD_ID.test(id) ? id : null;
}
// The ID a start's output line names, or null; an ID the prompt also holds may be the CLI echoing it.
export function startIdOf(line: string, prompt: string): string | null {
  const id = cloudIdOf(line);
  return id !== null && !prompt.includes(id) ? id : null;
}
export function isTrustQuestion(line: string): boolean {
  return TRUST.test(plain(line));
}
// A follow-up was queued when the process exits 0 and its output is one JSON object with `ok: true`.
export function followUpAnswered(output: string, code: number | null): boolean {
  if (code !== 0) return false;
  try {
    const answer: unknown = JSON.parse(output);
    return typeof answer === "object" && answer !== null && Reflect.get(answer, "ok") === true;
  } catch {
    return false;
  }
}
