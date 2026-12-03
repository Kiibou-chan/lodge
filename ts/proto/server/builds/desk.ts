// The building of a project's plans: one builder at a time in each part, in the part's own working
// copy, on the steps that are ready, in the order of the plans. What a builder does is kept as
// calls in the project's chat, so that a rewind takes it back and the page reads it from the same
// list as the plan; git keeps a commit of each step built.
import {
  type Plan,
  planningOf,
  planOn,
  plansOf,
  readySteps,
  type Step,
  stepsOf,
} from "../../shared/plans.ts";
import type { Ran } from "../../shared/sessions.ts";
import type { ChatEvent, Fresh } from "../chats/types.ts";
import { commitAll, workingCopy } from "./git.ts";
import { merging } from "./merging.ts";
import { type BuildPages, doingOf } from "./pages.ts";
import { type BuildRun, runBuild } from "./runner.ts";

type Body = Readonly<Record<string, unknown>>;
interface Deps {
  readonly events: (project: string) => readonly ChatEvent[];
  readonly note: (project: string, event: Fresh) => void;
  // The folder a project is built in; undefined where it has none.
  readonly folder: (project: string) => string | undefined;
  // The statement of a record of a project.
  readonly statement: (project: string, record: string) => Promise<string>;
  readonly label: (project: string) => string;
  // Whether builders are real here; without it nothing can be built.
  readonly live: boolean;
  // The model and effort a step is built with; the builder's own default without it.
  readonly ran?: (project: string, step: Step) => Ran;
  // The journal of each build, which a build's page reads.
  readonly pages: Pick<BuildPages, "began" | "heard" | "waits" | "brief">;
  // The merging agent, told of a conflict git reports in merging a part.
  readonly conflict?: (project: string, part: string) => void;
}
interface Running {
  readonly part: string;
  readonly step: string;
  readonly since: string;
  status: string;
  run: BuildRun | null;
}
const REPORT_LENGTH = 1200;
const person = { kind: "call", by: "person" } as const;
const builder = { kind: "call", by: "session" } as const;

// What a builder is handed: the step, what is recorded for it, and what was built before.
async function briefOf(deps: Deps, project: string, plans: readonly Plan[], step: Step) {
  const plan = planOn(plans, step.under) as Plan;
  const writes = plan.shape.files.flatMap((file) =>
    file.things
      .filter((thing) => thing.step === step.id)
      .map((thing) => `- ${file.path} (${file.state}): ${thing.name}, ${thing.text}`),
  );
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
    `Done when: ${step.shows}`,
    "",
    "The shape of the code agreed for this step, which you keep to:",
    ...(writes.length > 0 ? writes : ["- (none)"]),
    "",
    "What is recorded for this step:",
    ...(records.length > 0 ? records.map((text) => `- ${text}`) : ["- (nothing)"]),
    "",
    "Steps built before, with what their builders reported:",
    ...(before.length > 0
      ? before.map((each) => {
          const run = reported(each);
          const text = run && "text" in run ? run.text.slice(0, REPORT_LENGTH) : "";
          return `- ${each.name}: ${text}`;
        })
      : ["- (none)"]),
    ...(own.length > 0
      ? [
          "",
          "This step was worked on before. What happened, in order:",
          ...own.map((run) =>
            run.kind === "back"
              ? `- The author wrote: ${run.text}`
              : `- A builder ${run.kind === "built" ? "reported" : "asked"}: ${"text" in run ? run.text.slice(0, REPORT_LENGTH) : ""}`,
          ),
          "Act on the author's last words first.",
        ]
      : []),
    ...(await deps.pages.brief(project)),
  ].join("\n");
}

export function buildDesk(deps: Deps) {
  // The builder that runs on each part of each project; parts build at once, each in its own
  // working copy.
  const running = new Map<string, Running>();
  const keyOf = (project: string, part: string) => `${project}\n${part}`;
  const runsIn = (project: string) =>
    [...running].flatMap(([key, now]) => (key.startsWith(`${project}\n`) ? [now] : []));
  const git = merging(deps);
  // The projects whose ready steps are built one after another without a further start.
  const going = new Set<string>();
  const plans = (project: string) => plansOf(deps.events(project));
  const stepOf = (project: string, id: unknown, states: readonly Step["state"][]) => {
    const step = stepsOf(plans(project)).get(String(id));
    if (!step || !states.includes(step.state))
      throw new Error("This step has changed since the page was loaded. Reload the page.");
    return step;
  };
  const start = async (project: string, step: Step) => {
    const folder = deps.folder(project);
    if (!deps.live)
      throw new Error(
        "Builders do not run here: this prototype was started without a real session. Start it with one to build.",
      );
    if (folder === undefined)
      throw new Error(
        "This project has no folder to build in. Choose one in Settings, then start again.",
      );
    const key = keyOf(project, step.part);
    if (running.has(key))
      throw new Error("A builder is already working on this part. Wait until it has finished.");
    const now: Running = {
      part: step.part,
      step: step.id,
      since: new Date().toISOString(),
      status: "Starting",
      run: null,
    };
    running.set(key, now);
    const name = planOn(plans(project), step.part)?.name ?? step.part;
    const copy = await workingCopy(folder, project, step.part, name).catch((error: unknown) => {
      running.delete(key);
      throw error;
    });
    const ran = deps.ran?.(project, step);
    deps.note(project, { ...builder, tool: "build", step: step.id, ...(ran ? { ran } : {}) });
    const id = deps.events(project).at(-1)?.id ?? "";
    await deps.pages.began(project, id, step.id);
    const brief = await briefOf(deps, project, plans(project), step);
    const run = await runBuild(
      copy.path,
      brief,
      { project, run: id },
      (entry) => {
        deps.pages.heard(project, id, entry);
        now.status = doingOf(entry) ?? now.status;
      },
      ran,
    );
    now.run = run;
    void run.ended.then(async (ended) => {
      // A builder that was stopped or rewound away is no longer the one that runs.
      if (running.get(key) !== now) return;
      const commit =
        ended.outcome === "built"
          ? await commitAll(copy.path, `Build step “${step.name}”`).catch(() => null)
          : null;
      const waits = ended.outcome === "built" ? await deps.pages.waits(project, id) : 0;
      if (running.get(key) !== now) return;
      running.delete(key);
      deps.note(project, {
        ...builder,
        tool: "built",
        step: step.id,
        ...ended,
        files: run.files(),
        ...(commit !== null ? { commit, branch: copy.branch } : {}),
        run: id,
        ...(waits > 0 ? { waits } : {}),
      });
      await git.mergeIfDone(project, step.part);
      next(project);
    });
  };
  // Starts the next ready step of each part of a project that is built without further starts.
  const next = (project: string) => {
    if (!going.has(project)) return;
    const all = plans(project);
    // The steps of a part whose planning the author paused are not started.
    const { paused } = planningOf(deps.events(project));
    const ready = readySteps(all).filter(
      (each) => !paused.has(each.part) && !running.has(keyOf(project, each.part)),
    );
    const firsts = ready.filter((each, at) => ready.findIndex((o) => o.part === each.part) === at);
    // Nothing ready is a pause while a step waits for the author, and the end once all is built.
    if (firsts.length === 0) {
      if (runsIn(project).length === 0 && all.every((plan) => plan.state !== "building"))
        going.delete(project);
    } else for (const step of firsts) void start(project, step).catch(() => going.delete(project));
  };
  // Ends the builders of a project, or of one part of it.
  const halt = (project: string, part?: string) => {
    if (part === undefined) going.delete(project);
    const ended = runsIn(project).filter((now) => part === undefined || now.part === part);
    for (const now of ended) {
      running.delete(keyOf(project, now.part));
      now.run?.stop();
    }
    return ended;
  };
  return {
    // Ends what runs in a project without a note, as after a rewind of its chat.
    halt,
    // Builds one step that is ready, as "Run again" does after a taking back.
    build: (project: string, step: string) => start(project, stepOf(project, step, ["ready"])),
    // A step that the list calls building while nothing runs was cut off, as by a restart.
    settle(project: string) {
      const steps = new Set(runsIn(project).map((now) => now.step));
      for (const step of stepsOf(plans(project)).values())
        if (step.state === "building" && !steps.has(step.id))
          deps.note(project, { ...person, tool: "build-stop", step: step.id });
    },
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      const project = body["project"] as string;
      switch (operation) {
        case "build-read": {
          const runs = runsIn(project).map(({ step, since, status }) => ({ step, since, status }));
          return Promise.resolve({
            running: runs[0] ?? null,
            runs,
            merges: git.stopped(project),
            going: going.has(project),
            folder: deps.folder(project) ?? null,
            live: deps.live,
          });
        }
        case "build-start":
          return (async () => {
            if (body["step"] == null) {
              const [first] = readySteps(plans(project));
              if (!first)
                throw new Error(
                  "No step is ready to build. Reload the page to see the steps as they are now.",
                );
              await start(project, first);
              going.add(project);
              next(project);
            } else await start(project, stepOf(project, body["step"], ["ready"]));
            return {};
          })();
        case "build-stop": {
          // Without a step every builder of the project stops.
          const part =
            body["step"] == null
              ? undefined
              : stepsOf(plans(project)).get(String(body["step"]))?.part;
          for (const now of halt(project, part))
            deps.note(project, { ...person, tool: "build-stop", step: now.step });
          return Promise.resolve({});
        }
        case "build-diff":
          return git.changes(project, String(body["step"]));
        case "build-merge":
          return git.mergeIfDone(project, String(body["part"]), true).then(() => ({}));
        case "build-back":
          return (async () => {
            const step = stepOf(project, body["step"], ["built", "look", "asks", "ready"]);
            const text = typeof body["text"] === "string" ? body["text"].trim() : "";
            if (text === "") throw new Error("Write what the builder should know, and try again.");
            deps.note(project, { ...person, tool: "build-back", step: step.id, text });
            if (!running.has(keyOf(project, step.part)))
              await start(project, stepOf(project, step.id, ["ready"]));
            return {};
          })();
        case "build-ok": {
          const step = stepOf(project, body["step"], ["look"]);
          deps.note(project, { ...person, tool: "step-ok", step: step.id });
          return git.mergeIfDone(project, step.part).then(() => {
            next(project);
            return {};
          });
        }
        default:
          return undefined;
      }
    },
  };
}
