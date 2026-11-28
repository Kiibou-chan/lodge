import { byCodePoint, type Decision, type Draft, pyRepr } from "#core";
import { LodgeError } from "./errors.ts";

const MOST_NAME_BYTES = 255;
// Why name cannot be a file's name in a store, or null when it can.
export function plainNameProblem(name: string): string | null {
  if (["", ".", "..", ".git"].includes(name) || [...name].some((c) => "/\\\0".includes(c)))
    return `${pyRepr(name)} is not a plain file name`;
  if (!name.isWellFormed() || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name))
    return `${pyRepr(name)} holds a control, format, or separator character`;
  const size = new TextEncoder().encode(name).length;
  return size > MOST_NAME_BYTES
    ? `a file name is at most ${MOST_NAME_BYTES} bytes in UTF-8; this one has ${size}`
    : null;
}
export function attached(
  attachments: readonly (readonly [string, string])[],
  drafts: readonly Draft[],
): ReadonlyMap<string, string> {
  const named = new Map<string, string>();
  if (!attachments.length) return named;
  const created = drafts.filter((d) => d.kind === "decision" && !d.header.has("id")).length;
  if (created !== 1)
    throw new LodgeError(`--attach needs the add to create one decision, not ${created}`);
  const seen = new Set<string>();
  for (const [name, text] of attachments) {
    const problem = plainNameProblem(name);
    if (problem) throw new LodgeError(problem);
    const same = name.normalize("NFC");
    if (seen.has(same)) throw new LodgeError(`${same} is attached twice`);
    seen.add(same);
    named.set(name, text);
  }
  return named;
}
export function requireListed(decision: Decision, attached: ReadonlyMap<string, string>): void {
  const listed = [...new Set(decision.attachments)].sort(byCodePoint),
    wanted = [...attached.keys()].sort(byCodePoint);
  if (JSON.stringify(listed) !== JSON.stringify(wanted))
    throw new LodgeError(
      `the new decision lists [${listed.join(", ")}] in attachments, but the attached files are [${wanted.join(", ")}]; list exactly the attached names`,
    );
}
