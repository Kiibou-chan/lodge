// The lines of a plan's contract with the rows that work on each. The server's check of a plan
// and the plan's page both read them from here.
import type { ContractLine } from "./planCalls.ts";
import type { Plan, Step } from "./plans.ts";

export interface LineRows {
  // The line's place in the contract, from 1, as its mark "L1" says it.
  readonly line: number;
  readonly text: ContractLine["text"];
  readonly from: ContractLine["from"];
  // Each row that works on the line, with which part of it where it does only a part.
  readonly rows: readonly { readonly step: Step; readonly part: string | null }[];
  // How many of those rows are built: the line is met when all are.
  readonly built: number;
}

export const lineMark = (line: number) => `L${line}`;

export function linesOf(plan: Plan): readonly LineRows[] {
  return plan.contract.lines.map((each, at) => {
    const line = at + 1;
    const rows = plan.steps.flatMap((step) =>
      step.lines
        .filter((worked) => worked.line === line)
        .map((worked) => ({ step, part: worked.part ?? null })),
    );
    const steps = new Set(rows.map((row) => row.step));
    return {
      line,
      text: each.text,
      from: each.from,
      rows,
      built: [...steps].filter((step) => step.state === "built").length,
    };
  });
}

// The lines of a plan's contract that no row works on. In a later round of a part, a line that
// is unchanged against what is built was worked on by an earlier round.
export const unworkedLines = (plan: Plan): readonly LineRows[] =>
  linesOf(plan).filter(
    (each) =>
      each.rows.length === 0 &&
      plan.contract.lines[each.line - 1]?.change?.kind !== "unchanged",
  );
