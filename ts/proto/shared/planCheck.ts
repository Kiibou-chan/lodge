// What the plan check finds without a model: contract lines no row works on, the shape's own
// findings (a line whose paths reach no name, a name no path reaches, data nothing takes,
// returns, or holds), and a file another plan's shape makes that this shape does not mark as
// changed, or whose shape the plan does not need. The server tells the planner; the page shows
// each beside what it is about.
import { unworkedLines } from "./lines.ts";
import type { Plan } from "./plans.ts";
import { shapeGraph } from "./shapeMap.ts";
import { shapeFindings } from "./shapePaths.ts";
import { type SignatureKind, signatureFindings } from "./shapeShared.ts";
import type { ThingKind } from "./shapeTypes.ts";

export type About =
  | { readonly kind: "line"; readonly line: number }
  | { readonly kind: "row"; readonly step: string }
  | { readonly kind: "name"; readonly path: string; readonly name: string }
  | { readonly kind: "file"; readonly path: string };
export interface Finding {
  readonly about: About;
  readonly text: string;
  // What the planner fixes it in: the plan's rows, or its shape of the code.
  readonly in: "rows" | "shape";
  // For a finding about signatures: what kind of finding, of what kind of thing, and what the
  // text leaves out of a line of many.
  readonly signature?: {
    readonly kind: SignatureKind;
    readonly thing: ThingKind | null;
    readonly detail?: string;
  };
}

// A file of this shape that another plan's shape makes: it must be marked as changed, and the
// plan, or one of its rows, must need that shape.
function sharedFiles(plan: Plan, plans: readonly Plan[]): Finding[] {
  const needs = [...plan.needs, ...plan.steps.flatMap((step) => step.needs)].filter(
    (need) => need.of !== "contract",
  );
  return plan.shape.files.flatMap((file) =>
    plans
      .filter(
        (other) =>
          other.of !== plan.of &&
          other.shape.files.some((each) => each.path === file.path && each.state === "new"),
      )
      .flatMap((other): Finding[] => {
        const about = { kind: "file", path: file.path } as const;
        const rows = new Set([other.of, ...other.steps.map((step) => step.id)]);
        return [
          ...(file.state === "changed"
            ? []
            : [
                {
                  about,
                  text: `The shape of “${other.name}” makes this file: mark it as changed.`,
                  in: "shape" as const,
                },
              ]),
          ...(needs.some((need) => rows.has(need.on))
            ? []
            : [
                {
                  about,
                  text: `The shape of “${other.name}” makes this file, and this plan does not need that shape.`,
                  in: "shape" as const,
                },
              ]),
        ];
      }),
  );
}

export function planFindings(plan: Plan, plans: readonly Plan[]): readonly Finding[] {
  const unworked = unworkedLines(plan).map(
    ({ line }): Finding => ({
      about: { kind: "line", line },
      text: "No step works on this line.",
      in: "rows",
    }),
  );
  if (plan.shape.files.length === 0) return unworked;
  const graph = shapeGraph(plan, plans);
  const found = shapeFindings(plan, graph);
  const signatures = signatureFindings(plan, plans, graph).map(
    ({ path, name, text, kind, thing, detail }): Finding => ({
      about: { kind: "name", path, name },
      text,
      in: "shape",
      signature: { kind, thing, ...(detail === undefined ? {} : { detail }) },
    }),
  );
  return [
    ...unworked,
    ...found.lines.map(
      ({ line }): Finding => ({
        about: { kind: "line", line },
        text: "No path from an entry of the shape reaches a name for this line.",
        in: "shape",
      }),
    ),
    ...found.names.map(
      ({ path, name }): Finding => ({
        about: { kind: "name", path, name },
        text: "No path from an entry of the shape reaches this name.",
        in: "shape",
      }),
    ),
    ...found.data.map(
      ({ path, name }): Finding => ({
        about: { kind: "name", path, name },
        text: "Nothing takes, returns, or holds this data structure.",
        in: "shape",
      }),
    ),
    ...signatures,
    ...sharedFiles(plan, plans),
  ];
}
