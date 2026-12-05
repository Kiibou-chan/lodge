import { lineMark } from "../../../shared/lines.ts";
import { type About, type Finding, planFindings } from "../../../shared/planCheck.ts";
import type { Plan } from "../../../shared/plans.ts";
import { fileAnchor } from "../shape/CheckMark.tsx";

// One thing the plan check found, as the page shows it: what it is about, where that stands on
// the page, and whether a model found it or a plain check did.
export interface Found {
  readonly about: About;
  readonly text: string;
  readonly by: "plain" | "model";
  // For a finding about signatures: what kind, of what kind of thing.
  readonly signature?: Finding["signature"];
  readonly label: string;
  readonly href: string;
}

const where = (about: About, plan: Plan): { label: string; href: string } => {
  switch (about.kind) {
    case "line":
      return { label: `Contract line ${lineMark(about.line)}`, href: `#line-${about.line}` };
    case "row": {
      const at = plan.steps.findIndex((step) => step.id === about.step);
      return {
        label: `Step ${at + 1} “${plan.steps[at]?.name ?? ""}”`,
        href: `#row-${about.step}`,
      };
    }
    case "name":
      return {
        label: `${about.name} in ${about.path}`,
        href: `#${fileAnchor(plan.of, about.path)}`,
      };
    case "file":
      return { label: about.path, href: `#${fileAnchor(plan.of, about.path)}` };
  }
};

// Everything the plan check finds now: the plain checks, run on the plan as it stands, and what a
// model found on the rows and lines when the plan was proposed, without what a plain check says
// the same of. A line no row works on is no finding while the plan has no rows yet.
export function checkFound(plan: Plan, plans: readonly Plan[]): readonly Found[] {
  const plain = planFindings(plan, plans)
    .filter((each) => plan.steps.length > 0 || !(each.about.kind === "line" && each.in === "rows"))
    .map((each) => ({ ...each, by: "plain" as const }));
  const said = new Set(
    plain.flatMap((each) =>
      each.about.kind === "line" ? [`${each.about.line}|${each.text}`] : [],
    ),
  );
  const model = [
    ...plan.lineNotes
      .filter((note) => !said.has(`${note.line}|${note.text}`))
      .map((note) => ({ about: { kind: "line" as const, line: note.line }, text: note.text })),
    ...plan.steps.flatMap((step) =>
      step.notes.map((text) => ({ about: { kind: "row" as const, step: step.id }, text })),
    ),
  ].map((each) => ({ ...each, by: "model" as const }));
  return [...plain, ...model].map((each) => {
    const at = where(each.about, plan);
    const detail = "signature" in each ? each.signature?.detail : undefined;
    return { ...each, ...at, label: detail ? `${at.label}: ${detail}` : at.label };
  });
}
