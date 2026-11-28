// Checked against Claude Code 2.1.332 in an 80 by 24 terminal. The start `--cloud=<prompt>`, in a
// folder the CLI trusts, prints three lines, each ended by a carriage return and a newline:
// `Created cloud session: <title>` (the service's title), `View: https://claude.ai/code/session_<id>
// ?from=cli&m=0`, and `Resume with: claude --teleport session_<id>`, then exits 0 by itself. In a
// folder it does not trust it asks the trust question below and waits. The follow-up form below,
// through a pipe with its input closed, from an empty folder that is no repository, a text starting
// with `-` included, exits 0 with one line `{"ok":true,"session_id":…,"url":…}`; a malformed ID
// exits 1 with `ok:false`, and its error names a second ID form, `cse_…`, which CLOUD_ID does not
// take. Not checked: what a cloud session's hook sees (`ts/src/hook/report.ts`) and the network
// secret's form (`cloudSetup` in core).
import { CLOUD_ARGUMENT_LIMIT, CLOUD_ID, encodeUtf8 } from "#core";
import { plain } from "./lines.ts";
import { Refused } from "./local-agent.ts";

const START = "--cloud=";
// `View: https://claude.ai/code/session_…?…`, after escape sequences are cleaned: the one host
// and path, the ID the path's last segment.
const VIEW = /^View:\s+https:\/\/claude\.ai\/code\/(session_[A-Za-z0-9]{1,64})(?:[?#]\S*)?$/u;
// The workspace trust question for a folder the CLI has not been told to trust: in 2.1.332 "Is this
// a project you created or one you trust?" and its choice "Yes, I trust this folder".
const TRUST =
  /\bone you trust\b|\bI trust this folder\b|\bdo you trust\b|\btrust the files in this folder\b/iu;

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
// A terminal line may hold several, each ended by a carriage return.
export function cloudIdOf(line: string): string | null {
  for (const part of plain(line).split("\r")) {
    const id = VIEW.exec(part.trim())?.[1];
    if (id !== undefined) return CLOUD_ID.test(id) ? id : null;
  }
  return null;
}
// The ID a start's output line names, or null; an ID the prompt also holds, as sent or as the
// terminal shows it, may be the CLI echoing it.
export function startIdOf(line: string, prompt: string): string | null {
  const id = cloudIdOf(line);
  return id !== null && !prompt.includes(id) && !plain(prompt).includes(id) ? id : null;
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
