// A builder's calls to lodge: its checkpoints, which lodge checks, and its choices, result, and
// the commands that test and start the project, which are kept on the build.
import {
  type BuildEntry,
  CHECKPOINT_KINDS,
  type CheckpointKind,
  type Fresh,
  type TestFor,
} from "../../shared/build.ts";
import type { CodeRule } from "../../shared/codeRules.ts";
import { type Plan, planOn, plansOf, type Step, stepsOf } from "../../shared/plans.ts";
import type { ChatEvent } from "../chats/types.ts";
import { requireBuild } from "./capabilities.ts";
import type { JudgeAsk } from "./checks/ask.ts";
import { checkAt } from "./checks/checkpoint.ts";
import { type Context, checkpointsIn, earlierPointsOf, earlierTestsOf } from "./checks/context.ts";
import type { CheckSettings } from "./checks/settings.ts";
import { cut } from "./cut.ts";
import type { BuildJournal } from "./journal.ts";

type Body = Readonly<Record<string, unknown>>;
export interface CallDeps {
  readonly journal: BuildJournal;
  readonly events: (project: string) => readonly ChatEvent[];
  // The folder a step is built in, or the project's own folder without a step.
  readonly folder: (project: string, step?: string) => string | undefined;
  readonly statement: (project: string, record: string) => Promise<string>;
  readonly rules: (project: string) => readonly CodeRule[];
  readonly ask: JudgeAsk | null;
  // When each judged check runs, and whose an area is, as Settings say.
  readonly checks: CheckSettings;
}
const REPORT_LENGTH = 600;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const texts = (value: unknown) =>
  Array.isArray(value) ? value.map(text).filter((each) => each !== "") : [];
// The tests a builder named at a "tests" checkpoint, each with whole line numbers from 1.
const testsFor = (listed: readonly Body[]): readonly TestFor[] =>
  listed.flatMap((each) => {
    const name = text(each["name"]);
    const lines = Array.isArray(each["lines"])
      ? each["lines"].filter((line): line is number => Number.isInteger(line) && line > 0)
      : [];
    return name === "" ? [] : [{ name, lines }];
  });

// The step a build is of, from the entry that began it.
export const stepOfRun = (entries: readonly BuildEntry[]) => {
  const began = entries.find((entry) => entry.kind === "began");
  return began?.kind === "began" ? began.step : null;
};
// The latest command of a kind that any build of a project named.
export function lastSaid<K extends "starts-with" | "tests-with">(
  all: readonly BuildEntry[],
  kind: K,
): Extract<BuildEntry, { kind: K }> | null {
  return (all.findLast((entry) => entry.kind === kind) as Extract<BuildEntry, { kind: K }>) ?? null;
}

async function contextFor(
  deps: CallDeps,
  project: string,
  run: string,
  point: Context["point"],
): Promise<Context> {
  const all = deps.journal.all(project);
  const entries = deps.journal.of(project, run);
  const plans = plansOf(deps.events(project));
  const id = stepOfRun(entries) ?? "";
  const step = stepsOf(plans).get(id) as Step;
  const plan = planOn(plans, step.under) as Plan;
  const earlier = checkpointsIn(entries).filter(
    (each) => each.id !== point.id && each.point === point.point && each.thing === point.thing,
  );
  const previous = earlier.at(-1);
  const before = previous
    ? entries.flatMap((entry) =>
        entry.kind === "check" && entry.checkpoint === previous.id
          ? entry.found.map((found) => ({
              check: entry.check,
              found,
              answer: point.answers[found.id] ?? null,
            }))
          : [],
      )
    : [];
  const at = plan.steps.findIndex((each) => each.id === id);
  return {
    project,
    folder: deps.folder(project, id) ?? "",
    point,
    entries,
    shape: plan.shape.files.flatMap((file) => {
      const things = file.things.filter((thing) => thing.step === id).map((thing) => thing.name);
      return things.length > 0 ? [{ path: file.path, things }] : [];
    }),
    unchecked: plan.shape.files.flatMap((file) =>
      file.things.flatMap((thing) =>
        thing.step === id && (thing.kind === "test" || thing.kind === "data") ? [thing.name] : [],
      ),
    ),
    earlierPoints: earlierPointsOf(all, id, run),
    earlierTests: earlierTestsOf(all, id),
    testCommand: lastSaid(all, "tests-with")?.command ?? null,
    build: { step: id, run },
    row: { name: step.name, text: step.text, shows: step.shows },
    contract: plan.contract.lines.map((line) => line.text),
    later: plan.steps.slice(at + 1).map((each) => `${each.name}: ${each.text}`),
    earlier: [...stepsOf(plans).values()].flatMap((each) => {
      const report = each.id === id ? undefined : each.runs.findLast((r) => r.kind === "built");
      return report && "text" in report ? [`${each.name}: ${cut(report.text, REPORT_LENGTH)}`] : [];
    }),
    records: await Promise.all(step.records.map((record) => deps.statement(project, record))),
    answers: step.runs.flatMap((each) => (each.kind === "back" ? [each.text] : [])),
    rules: deps.rules(project),
    before,
  };
}

// The answer to one call of a builder, as the text it reads.
export async function builderCall(deps: CallDeps, body: Body): Promise<{ text: string }> {
  const project = String(body["project"]);
  const run = String(body["run"]);
  const requireActive = () => requireBuild(project, run, body["token"]);
  requireActive();
  const entries = await deps.journal.load(project).then(() => deps.journal.of(project, run));
  if (stepOfRun(entries) === null)
    throw new Error("This build is not known to Lodge. Reload the page.");
  const add = (fresh: Fresh) => {
    requireActive();
    return deps.journal.add(project, run, fresh);
  };
  const count = (kind: BuildEntry["kind"]) => entries.filter((entry) => entry.kind === kind).length;
  switch (body["tool"]) {
    case "checkpoint": {
      const kind = body["kind"] as CheckpointKind;
      if (!CHECKPOINT_KINDS.includes(kind)) throw new Error('kind is "tests", "thing", or "step".');
      const thing = kind === "step" ? null : text(body["thing"]) || null;
      if (kind !== "step" && thing === null)
        throw new Error("Name the thing of the shape of the code in thing.");
      const answers = Array.isArray(body["answers"])
        ? Object.fromEntries(
            (body["answers"] as Body[]).map((each) => [text(each["finding"]), text(each["text"])]),
          )
        : {};
      const points = checkpointsIn(entries);
      const point = (await add({
        kind: "checkpoint",
        id: `c${points.length + 1}`,
        point: kind,
        thing,
        own: body["own"] === true,
        files: texts(body["files"]),
        answers,
        round: points.filter((each) => each.point === kind && each.thing === thing).length + 1,
        ...(kind === "tests" && Array.isArray(body["tests"])
          ? { tests: testsFor(body["tests"] as Body[]) }
          : {}),
      })) as Context["point"];
      let found = entries.flatMap((entry) => (entry.kind === "check" ? entry.found : [])).length;
      const context = { ...(await contextFor(deps, project, run, point)), signal: requireActive() };
      const checked = await checkAt(
        context,
        deps.ask,
        () => {
          found += 1;
          return `f${found}`;
        },
        deps.checks.timingOf,
      );
      for (const check of checked.checks) await add(check);
      return { text: checked.text };
    }
    case "choice": {
      const dropped = Array.isArray(body["dropped"])
        ? (body["dropped"] as Body[]).map((each) => ({
            text: text(each["text"]),
            why: text(each["why"]),
          }))
        : [];
      await add({
        kind: "choice",
        id: `k${count("choice") + 1}`,
        text: text(body["text"]),
        why: text(body["why"]),
        area: text(body["area"]) || null,
        dropped,
      });
      return { text: "Noted." };
    }
    case "result": {
      const shows = (body["shows"] ?? {}) as Body;
      const kind = ["tests", "command", "look"].includes(String(shows["kind"]))
        ? (shows["kind"] as "tests" | "command" | "look")
        : "tests";
      await add({
        kind: "result",
        text: text(body["text"]),
        shows: {
          kind,
          ...(text(shows["command"]) ? { command: text(shows["command"]) } : {}),
          ...(texts(shows["steps"]).length > 0 ? { steps: texts(shows["steps"]) } : {}),
        },
        unchecked: texts(body["unchecked"]),
      });
      return { text: "Noted. Now call checkpoint with kind step." };
    }
    case "starts-with":
      await add({
        kind: "starts-with",
        command: text(body["command"]),
        address: text(body["address"]),
      });
      return { text: "Proposed for the project." };
    case "tests-with":
      await add({ kind: "tests-with", command: text(body["command"]) });
      return {
        text: "Proposed for the project. Lodge runs approved test commands at checkpoints.",
      };
    default:
      throw new Error(`No call ${String(body["tool"])}.`);
  }
}
