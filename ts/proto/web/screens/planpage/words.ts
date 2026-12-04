import type { LineRows } from "../../../shared/lines.ts";
import type { Plan } from "../../../shared/plans.ts";

interface Stands {
  readonly text: string;
  readonly tone?: string;
}
const PROPOSED: Stands = { text: "Proposed", tone: "start" };

// How far a contract or a shape of the code is: who gave its go, "Proposed" while it waits for
// one, or "Draft" while it is written and not proposed.
export function gateWords(gate: Plan["contract"] | Plan["shape"]): Stands | null {
  if (gate.state === "none") return null;
  if (gate.state === "written") return { text: "Draft" };
  if (gate.state !== "accepted") return PROPOSED;
  return { text: gate.by === "person" ? "Accepted by you" : "Decided by the session" };
}

// How far a plan's rows are: "Proposed" while any has no go, then how many are built.
export function rowsWords(plan: Plan): Stands | null {
  if (plan.steps.length === 0) return null;
  if (plan.steps.some((step) => step.state === "draft")) return PROPOSED;
  const built = plan.steps.filter((step) => step.state === "built").length;
  if (built === plan.steps.length) return { text: "Built" };
  return { text: `${built} of ${plan.steps.length} rows built` };
}

// Who wrote the contract's lines, said once above them: null when every line names its source.
export function authorWords(lines: readonly LineRows[]): string | null {
  const unsourced = lines.filter((line) => line.from.length === 0).length;
  if (unsourced === 0) return null;
  if (unsourced === lines.length) return "These lines come from the session.";
  return "Lines with no “From:” under them come from the session.";
}
