// The lines of its plan's contract that a row names, as a session gives them.
import type { RowLine } from "../../shared/planCalls.ts";
import type { Plan } from "../../shared/plans.ts";

const SHAPE =
  '"lines" names the lines of the plan\'s contract the step works on. Give each "line", its place in the contract from 1. Where the step does only a piece of the line, give "part" too, a few words that name which piece';

// The lines a row names, or a refusal: each a line of the plan's contract, named once.
export function rowLinesIn(plan: Plan, value: unknown): readonly RowLine[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(SHAPE);
  const count = plan.contract.lines.length;
  const lines = value.map((each: unknown): RowLine => {
    if (typeof each !== "object" || each === null) throw new Error(SHAPE);
    const { line, part } = each as Readonly<Record<string, unknown>>;
    if (typeof line !== "number" || !Number.isInteger(line) || line < 1 || line > count)
      throw new Error(
        `${String(line)} is no line of the contract of “${plan.name}”, which has ${count} ${count === 1 ? "line" : "lines"}: ${SHAPE}`,
      );
    if (part !== undefined && (typeof part !== "string" || part.trim() === ""))
      throw new Error(SHAPE);
    return typeof part === "string" ? { line, part: part.trim() } : { line };
  });
  const twice = lines.find((each, at) => lines.findIndex((o) => o.line === each.line) !== at);
  if (twice)
    throw new Error(
      `line ${twice.line} is named twice: name each line once, with "part" where the step does only a piece of it`,
    );
  return lines;
}
