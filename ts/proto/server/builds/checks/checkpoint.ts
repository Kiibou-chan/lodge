// The checks of one checkpoint: those without a model always, and those a model answers where
// their timing says. A finding goes back to the builder once; at the checkpoint's next call what
// still stands is left for the author.
import { type Found, type Fresh, JUDGED_CHECKS, type JudgedCheck } from "../../../shared/build.ts";
import type { JudgeAsk } from "./ask.ts";
import type { Context } from "./context.ts";
import { judge } from "./judges.ts";
import { type Checked, plainChecks } from "./plain.ts";
import type { CheckSettings } from "./settings.ts";

type CheckEntry = Extract<Fresh, { kind: "check" }>;
type TimingOf = CheckSettings["timingOf"];

// The judged checks that run at this checkpoint, each with the context it reads. At the call after
// findings only those that sent the builder something read again. Rules judged at a thing's
// checkpoint run there too, with only those rules.
function judgedAt(
  context: Context,
  timingOf: TimingOf,
): readonly (readonly [JudgedCheck, Context])[] {
  const { point, project } = context;
  if (point.round > 1)
    return JUDGED_CHECKS.filter((check) =>
      context.before.some((each) => each.check === check && each.found.about === undefined),
    ).map((check) => [check, context] as const);
  const timed = JUDGED_CHECKS.filter((check) => timingOf(project, check) === point.point);
  const rules = context.rules.filter((rule) => point.point === "step" || rule.when === point.point);
  const withRules = { ...context, rules };
  return [
    ...timed.map((check) => [check, check === "rules-choices" ? withRules : context] as const),
    ...(!timed.includes("rules-choices") && point.point === "thing" && rules.length > 0
      ? [["rules-choices", withRules] as const]
      : []),
  ];
}

const line = (found: Found) => `- [${found.id}] ${found.text}`;

// What the builder reads as the answer to its checkpoint call.
function toBuilder(round: number, entries: readonly CheckEntry[]): string {
  const all = entries.flatMap((entry) => entry.found);
  const its = all.filter((found) => found.about === undefined);
  const hers = all.length - its.length;
  const forHer =
    hers > 0
      ? `\n${hers === 1 ? "One finding is" : `${hers} findings are`} left for the author. Continue with the step.`
      : "";
  if (its.length === 0)
    return `lodge ran ${entries.length} checks and found nothing for you. Continue with the step.${forHer}`;
  if (round > 1)
    return `These findings remain open and wait for the author. Continue with the step:\n${its.map(line).join("\n")}${forHer}`;
  return `lodge found:\n${its.map(line).join("\n")}\nFix what you agree with. Then call \`checkpoint\` again with the same \`kind\` and \`thing\`. In \`answers\`, give each finding's ID and say what you did, or why the finding does not apply.${forHer}`;
}

// The ID a finding had at the round before, where it stands again: the same text of the same
// check, or else the one at its place where the check found as many as before.
function earlierId(context: Context, checked: Checked, at: number): string | null {
  const before = context.before.filter((each) => each.check === checked.check);
  const text = checked.found[at]?.text;
  const same = before.find((each) => each.found.text === text);
  if (same) return same.found.id;
  return before.length === checked.found.length ? (before[at]?.found.id ?? null) : null;
}

// Runs the checks of a checkpoint. `id` gives each new finding its ID.
export async function checkAt(
  context: Context,
  ask: JudgeAsk | null,
  id: () => string,
  timingOf: TimingOf,
): Promise<{ readonly checks: readonly CheckEntry[]; readonly text: string }> {
  const plain = await plainChecks(context);
  const judged = ask
    ? await Promise.all(judgedAt(context, timingOf).map(([check, read]) => judge(ask, read, check)))
    : [];
  const entry = (checked: Checked & { cost?: CheckEntry["cost"] }): CheckEntry => ({
    kind: "check",
    checkpoint: context.point.id,
    check: checked.check,
    read: checked.read,
    outcome: checked.failed ? "failed" : checked.found.length > 0 ? "found" : "passed",
    found: checked.found.map((found, at) => ({
      ...found,
      id: earlierId(context, checked, at) ?? id(),
    })),
    ...(checked.cost ? { cost: checked.cost } : {}),
  });
  const checks = [...plain, ...judged].map(entry);
  return { checks, text: toBuilder(context.point.round, checks) };
}
