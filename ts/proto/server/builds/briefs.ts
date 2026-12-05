import { type Plan, planOn, type Step, stepsOf } from "../../shared/plans.ts";
import { shapeGraph } from "../../shared/shapeMap.ts";
import { bareName } from "../../shared/shapeRefs.ts";
import { signatureBrief } from "../../shared/shapeStub.ts";
import type { Signature } from "../../shared/shapeTypes.ts";
import { cut } from "./cut.ts";
import type { BuildPages } from "./pages.ts";

const REPORT_LENGTH = 1200;

interface Deps {
  // The statement of a record of a project.
  readonly statement: (project: string, record: string) => Promise<string>;
  readonly label: (project: string) => string;
  readonly pages: Pick<BuildPages, "brief">;
}

// What a builder is handed: the step, what is recorded for it, and what was built before.
export async function briefOf(deps: Deps, project: string, plans: readonly Plan[], step: Step) {
  const plan = planOn(plans, step.under) as Plan;
  const writes = plan.shape.files.flatMap((file) =>
    file.things
      .filter((thing) => thing.step === step.id)
      .flatMap((thing) => [
        `- ${file.path} (${file.state}): ${thing.name}, ${thing.text}`,
        ...(thing.signature
          ? signatureBrief(bareName(thing.name), thing.signature).map((line) => `    ${line}`)
          : []),
      ]),
  );
  const graph = shapeGraph(plan, plans);
  const promised = new Map(
    graph.lines.flatMap((line) => {
      const user = graph.names.get(line.from);
      const used = graph.names.get(line.to);
      return user?.step === step.id && used?.signature && used.step !== step.id
        ? [[used.key, used] as const]
        : [];
    }),
  );
  const uses = [...promised.values()].flatMap((used) => {
    const [first = "", ...rest] = signatureBrief(used.bare, used.signature as Signature);
    const where = used.side === "other" ? `${used.path} (of ${used.planName})` : used.path;
    return [`- ${where}: ${first}`, ...rest.map((line) => `    ${line}`)];
  });
  const all = stepsOf(plans);
  const records = await Promise.all(step.records.map((id) => deps.statement(project, id)));
  const reported = (each: Step) => each.runs.findLast((run) => run.kind === "built");
  const before = [...all.values()].filter((each) => each.id !== step.id && reported(each));
  const own = step.runs.filter(
    (run) => run.kind === "back" || run.kind === "built" || run.kind === "asks",
  );
  return [
    `Project: ${deps.label(project)}`,
    `Part: ${planOn(plans, step.part)?.name ?? plan.name}`,
    ...(plan.parent !== null ? [`Subpart: ${plan.name}`] : []),
    "",
    `What “${plan.name}” can do when all of it is built:`,
    ...plan.contract.lines.map((line) => `- ${line.text}`),
    "",
    `Step to build: ${step.name}`,
    `What it builds: ${step.text}`,
    `How one sees that it is built: ${step.shows}`,
    "",
    "The shape of the code agreed for this step, which you keep to:",
    ...(writes.length > 0 ? writes : ["- (none)"]),
    ...(uses.length > 0
      ? ["", "Names of other steps that this step uses, with what each promises:", ...uses]
      : []),
    "",
    "What is recorded for this step:",
    ...(records.length > 0 ? records.map((text) => `- ${text}`) : ["- (nothing)"]),
    "",
    "Steps built before, with what their builders reported:",
    ...(before.length > 0
      ? before.map((each) => {
          const run = reported(each);
          const text = run && "text" in run ? cut(run.text, REPORT_LENGTH) : "";
          return `- ${each.name}: ${text}`;
        })
      : ["- (none)"]),
    ...(await deps.pages.brief(project)),
    ...(own.length > 0
      ? [
          "",
          "This step was worked on before. What happened, in order:",
          ...own.map((run) =>
            run.kind === "back"
              ? `- ${run.by === "session" ? "The coordinator" : "The author"} wrote: ${run.text}`
              : `- An earlier builder of this step ${run.kind === "built" ? "reported" : "asked"}: ${"text" in run ? cut(run.text, REPORT_LENGTH) : ""}`,
          ),
          "Where the author and the coordinator both wrote, the later words win. Act on those first.",
        ]
      : []),
  ].join("\n");
}
