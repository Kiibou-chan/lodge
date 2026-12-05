// The building of a project's plans: one builder at a time in each part, in the part's own working
// copy, on the steps that are ready, in the order of the plans. What a builder does is kept as
// calls in the project's chat, so that a rewind takes it back and the page reads it from the same
// list as the plan; git keeps a commit of each step built.
import { planningOf, planOn, plansOf, readySteps, type Step, stepsOf } from "../../shared/plans.ts";
import type { Ran } from "../../shared/sessions.ts";
import type { ChatEvent, Fresh } from "../chats/types.ts";
import { briefOf } from "./briefs.ts";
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
const person = { kind: "call", by: "person" } as const;
const builder = { kind: "call", by: "session" } as const;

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
  // The rework that holds the building of a part; null where nothing does.
  const heldBy = (project: string, part: string) => planningOf(deps.events(project)).heldBy(part);
  // The steps that are ready and that no rework holds.
  const free = (project: string) => {
    const planning = planningOf(deps.events(project));
    return readySteps(planning.plans).filter((step) => planning.heldBy(step.part) === null);
  };
  const stepOf = (project: string, id: unknown, states: readonly Step["state"][]) => {
    const step = stepsOf(plans(project)).get(String(id));
    if (!step || !states.includes(step.state))
      throw new Error("This step has changed since the page was loaded. Reload the page.");
    return step;
  };
  const refuseHeld = (project: string, part: string) => {
    const held = heldBy(project, part);
    if (held)
      throw new Error(
        `Building the features is held while the rework “${held.name}” is in progress. Build its stages first: building the features resumes once each of them is built or dropped.`,
      );
  };
  const start = async (project: string, step: Step) => {
    refuseHeld(project, step.part);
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
    const ready = free(project).filter(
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
              // A ready step that a rework holds is refused with the hold's reason.
              const first = free(project)[0] ?? readySteps(plans(project))[0];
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
            if (!running.has(keyOf(project, step.part))) refuseHeld(project, step.part);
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
