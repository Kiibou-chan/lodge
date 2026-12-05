// The building of a project's plans: one builder at a time in each part, in the part's own working
// copy, on the steps that are ready, in the order of the plans. What a builder does is kept as
// calls in the project's chat, so that a rewind takes it back and the page reads it from the same
// list as the plan; git keeps a commit of each step built.
import { latestBuild } from "../../shared/latestBuild.ts";
import { isCall } from "../../shared/planCalls.ts";
import { planningOf, planOn, plansOf, readySteps, type Step, stepsOf } from "../../shared/plans.ts";
import type { Ran } from "../../shared/sessions.ts";
import type { ChatEvent, Fresh } from "../chats/types.ts";
import { briefOf } from "./briefs.ts";
import { openBuild } from "./capabilities.ts";
import { cleanCopy, commitAll, serialRepository, workingCopy } from "./git.ts";
import { allowRepository, registerRepository } from "./gitProcess.ts";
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
  id?: string;
  readonly cancel: AbortController;
  closeCalls: () => void;
  finishing: boolean;
  readonly idle: PromiseWithResolvers<void>;
}
const person = { kind: "call", by: "person" } as const;
const COMMIT_FAILED =
  "Git could not save this step. Resolve the Git error and send the step back. ";
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

const builder = { kind: "call", by: "session" } as const;

export function buildDesk(
  deps: Deps,
  work: {
    workingCopy: typeof workingCopy;
    commitAll: typeof commitAll;
    runBuild: typeof runBuild;
    prepare?: typeof allowRepository;
    clean?: typeof cleanCopy;
  } = { workingCopy, commitAll, runBuild, prepare: allowRepository, clean: cleanCopy },
) {
  // The builder that runs on each part of each project; parts build at once, each in its own
  // working copy.
  const running = new Map<string, Running>();
  const keyOf = (project: string, part: string) => `${project}\n${part}`;
  const runsIn = (project: string) =>
    [...running].flatMap(([key, now]) => (key.startsWith(`${project}\n`) ? [now] : []));
  const git = merging(deps);
  // The projects whose ready steps are built one after another without a further start.
  const going = new Set<string>();
  const pausedForTakeBack = new Map<string, PromiseWithResolvers<void>>();
  // The parts built while a take-back held the pause; their merge and the next start wait for its end.
  const afterTakeBack = new Map<string, Set<string>>();
  const mergingNow = new Map<string, Set<Promise<void>>>();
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
  const changedBuild = () => new Error("This build has changed. Reload the page and try again.");
  const requireRun = (step: Step, expected: unknown) => {
    const run = latestBuild(step);
    if (expected !== undefined && expected !== run) throw changedBuild();
    return run;
  };
  const refuseHeld = (project: string, part: string) => {
    const held = heldBy(project, part);
    if (held)
      throw new Error(
        `Building the features is held while the rework “${held.name}” is in progress. Build its stages first: building the features resumes once each of them is built or dropped.`,
      );
  };
  const cleaned = new WeakSet<ChatEvent>();
  const unsavedStep = (project: string, part: string) => {
    const steps = new Set<string>();
    const unsaved = new Map<string, ChatEvent>();
    for (const event of deps.events(project)) {
      if (isCall(event, "take-back") && event.branches.some((branch) => branch.part === part))
        unsaved.clear();
      if (isCall(event, "step") && event.part === part) steps.add(event.id);
      if (!isCall(event, "built") || !steps.has(event.step)) continue;
      if (event.outcome === "failed" && event.text.startsWith(COMMIT_FAILED))
        if (!cleaned.has(event)) unsaved.set(event.step, event);
      if (event.outcome === "built") unsaved.delete(event.step);
    }
    return unsaved.entries().next().value;
  };
  const requireSaved = (project: string, step: Step, retry: boolean) => {
    const unsaved = unsavedStep(project, step.part);
    if (!unsaved || (retry && unsaved[0] === step.id)) return;
    const refusal = () =>
      new Error(
        "Git could not save the previous step. Resolve the Git error and send that step back before building this part.",
      );
    const folder = deps.folder(project);
    if (!work.clean || !folder) throw refusal();
    return work
      .clean(folder, project, step.part)
      .catch(() => false)
      .then((clean) => {
        if (!clean) throw refusal();
        cleaned.add(unsaved[1]);
        if (unsavedStep(project, step.part)) throw refusal();
      });
  };
  const requireIdle = (project: string) => {
    if (pausedForTakeBack.has(project))
      throw new Error("Work is being taken back. Wait for it to finish, then try again.");
  };
  const merge = (project: string, part: string, force = false) => {
    requireIdle(project);
    const jobs = mergingNow.get(project) ?? new Set<Promise<void>>();
    mergingNow.set(project, jobs);
    const folder = deps.folder(project);
    const job = (async () => {
      if (folder && work.prepare) await registerRepository(folder, project);
      await git.mergeIfDone(project, part, force);
    })();
    jobs.add(job);
    return job.finally(() => {
      jobs.delete(job);
      if (jobs.size === 0) mergingNow.delete(project);
    });
  };
  const resumeAfterTakeBack = (project: string) => {
    const parts = afterTakeBack.get(project);
    if (!parts || pausedForTakeBack.has(project)) return;
    afterTakeBack.delete(project);
    void Promise.allSettled([...parts].map((part) => merge(project, part))).then((results) => {
      for (const result of results)
        if (result.status === "rejected") console.error("build:", result.reason);
      if (!pausedForTakeBack.has(project)) next(project);
      else afterTakeBack.set(project, parts);
    });
  };
  const waitForTakeBack = async (project: string, now: Running) => {
    const paused = pausedForTakeBack.get(project);
    if (!paused || now.cancel.signal.aborted) return;
    const stopped = Promise.withResolvers<void>();
    const release = () => stopped.resolve();
    now.cancel.signal.addEventListener("abort", release, { once: true });
    try {
      await Promise.race([paused.promise, stopped.promise]);
    } finally {
      now.cancel.signal.removeEventListener("abort", release);
    }
  };
  const start = async (project: string, step: Step, retry = false) => {
    requireIdle(project);
    refuseHeld(project, step.part);
    const cleanedCopy = requireSaved(project, step, retry);
    if (cleanedCopy) await cleanedCopy;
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
      cancel: new AbortController(),
      closeCalls: () => {},
      finishing: false,
      idle: Promise.withResolvers<void>(),
    };
    running.set(key, now);
    const active = () => running.get(key) === now && !now.cancel.signal.aborted;
    let releaseTrust: (() => void) | undefined;
    const release = () => {
      releaseTrust?.();
      now.closeCalls();
      if (running.get(key) === now) running.delete(key);
      now.idle.resolve();
    };
    let id: string | undefined;
    const failed = (text: string) => ({ outcome: "failed" as const, text });
    try {
      const name = planOn(plans(project), step.part)?.name ?? step.part;
      const ran = deps.ran?.(project, step);
      const buildBegan = async () => {
        deps.note(project, { ...builder, tool: "build", step: step.id, ...(ran ? { ran } : {}) });
        const runId = deps.events(project).at(-1)?.id ?? "";
        id = runId;
        now.id = runId;
        await deps.pages.began(project, runId, step.id);
        return runId;
      };
      if (work.prepare) {
        await buildBegan();
        if (!active()) return false;
        releaseTrust = await work.prepare(folder, project, now.cancel.signal);
        if (!active()) return false;
      }
      if (pausedForTakeBack.has(project)) await waitForTakeBack(project, now);
      if (!active()) return false;
      const copy = await work.workingCopy(folder, project, step.part, name);
      if (!active()) return false;
      const runId = id ?? (await buildBegan());
      if (!active()) return false;
      const brief = await briefOf(deps, project, plans(project), step);
      if (!active()) return false;
      const capability = openBuild(project, runId);
      now.closeCalls = capability.close;
      const run = await work.runBuild(
        copy.path,
        brief,
        { project, run: runId, token: capability.token },
        (entry) => {
          if (!active()) return;
          deps.pages.heard(project, runId, entry);
          now.status = doingOf(entry) ?? now.status;
        },
        ran,
        now.cancel.signal,
      );
      if (!active()) {
        run.stop();
        await run.ended.catch(() => undefined);
        return false;
      }
      now.run = run;
      void run.ended
        .catch((error: unknown) => failed(errorText(error)))
        .then(async (report) => {
          now.closeCalls();
          if (pausedForTakeBack.has(project)) await waitForTakeBack(project, now);
          if (!active()) return;
          now.finishing = true;
          now.status = "Saving";
          let ended = report;
          let commit: string | null = null;
          let waits = 0;
          if (ended.outcome === "built") {
            try {
              commit = await serialRepository(folder, () =>
                work.commitAll(copy.path, `Build step “${step.name}”`),
              );
            } catch (error) {
              ended = failed(COMMIT_FAILED + errorText(error));
            }
            if (ended.outcome === "built") {
              try {
                waits = await deps.pages.waits(project, runId);
              } catch (error) {
                waits = 1;
                ended = {
                  ...ended,
                  text: `${ended.text}\nLodge could not read the checks. ${errorText(error)}`,
                };
              }
            }
          }
          deps.note(project, {
            ...builder,
            tool: "built",
            step: step.id,
            ...ended,
            files: run.files(),
            ...(commit !== null ? { commit, branch: copy.branch } : {}),
            run: runId,
            ...(waits > 0 ? { waits } : {}),
          });
          if (ended.outcome === "built") {
            if (pausedForTakeBack.has(project))
              afterTakeBack.set(
                project,
                new Set([...(afterTakeBack.get(project) ?? []), step.part]),
              );
            else await merge(project, step.part);
          }
        })
        .catch((error: unknown) => {
          console.error("build:", error);
        })
        .finally(() => {
          release();
          if (now.cancel.signal.aborted) return;
          if (pausedForTakeBack.has(project))
            afterTakeBack.set(project, afterTakeBack.get(project) ?? new Set());
          else next(project);
        });
      return true;
    } catch (error) {
      if (!active()) return false;
      if (id !== undefined)
        deps.note(project, {
          ...builder,
          tool: "built",
          step: step.id,
          ...failed(errorText(error)),
          files: [],
          run: id,
        });
      throw error;
    } finally {
      if (now.run === null) release();
    }
  };
  // Starts the next ready step of each part of a project that is built without further starts.
  const next = (project: string) => {
    if (!going.has(project) || pausedForTakeBack.has(project)) return;
    const all = plans(project);
    // The steps of a part whose planning the author paused are not started.
    const { paused } = planningOf(deps.events(project));
    const ready = free(project).filter(
      (each) =>
        !paused.has(each.part) &&
        !running.has(keyOf(project, each.part)) &&
        unsavedStep(project, each.part) === undefined,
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
    const ended = runsIn(project).filter(
      (now) =>
        !now.cancel.signal.aborted && !now.finishing && (part === undefined || now.part === part),
    );
    for (const now of ended) {
      now.cancel.abort();
      now.closeCalls();
      now.status = "Stopping";
      now.run?.stop();
    }
    return ended;
  };
  return {
    // Ends what runs in a project without a note, as after a rewind of its chat.
    halt,
    async stopForTakeBack(project: string, part: string) {
      const stopped = halt(project, part);
      const pending = runsIn(project).filter((now) => now.part === part);
      await Promise.all(pending.map((now) => now.idle.promise));
      return stopped;
    },
    async withIdle<T>(project: string, task: () => Promise<T>, requireStopped = false): Promise<T> {
      requireIdle(project);
      const paused = Promise.withResolvers<void>();
      pausedForTakeBack.set(project, paused);
      try {
        await Promise.allSettled([
          ...runsIn(project)
            .filter((now) => now.finishing)
            .map((now) => now.idle.promise),
          ...(mergingNow.get(project) ?? []),
        ]);
        if (requireStopped && runsIn(project).length > 0)
          throw new Error(
            "A builder is working on this project. Wait for it to finish before bringing back this run.",
          );
        return await task();
      } finally {
        pausedForTakeBack.delete(project);
        paused.resolve();
        resumeAfterTakeBack(project);
      }
    },
    // Builds one step that is ready, as "Run again" does after a taking back.
    build: async (project: string, id: string) => {
      const step = stepOf(project, id, ["ready"]);
      const stopping = running.get(keyOf(project, step.part));
      if (stopping?.cancel.signal.aborted) await stopping.idle.promise;
      await start(project, stepOf(project, id, ["ready"]));
    },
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
          const runs = runsIn(project).map(({ step, since, status, id }) => ({
            step,
            since,
            status,
            run: id,
          }));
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
              const ready = free(project);
              const first =
                ready.find((step) => unsavedStep(project, step.part) === undefined) ??
                ready[0] ??
                readySteps(plans(project))[0];
              if (!first)
                throw new Error(
                  "No step is ready to build. Reload the page to see the steps as they are now.",
                );
              if (await start(project, first)) {
                going.add(project);
                next(project);
              }
            } else await start(project, stepOf(project, body["step"], ["ready"]));
            return {};
          })();
        case "build-stop": {
          const selected = body["step"];
          const active =
            selected == null ? undefined : runsIn(project).find((now) => now.step === selected);
          if (selected != null && (!active || active.id !== body["run"])) throw changedBuild();
          const part = active?.part;
          for (const now of halt(project, part))
            deps.note(project, { ...person, tool: "build-stop", step: now.step });
          return Promise.resolve({});
        }
        case "build-diff":
          return git.changes(project, String(body["step"]));
        case "build-merge":
          return merge(project, String(body["part"]), true).then(() => ({}));
        case "build-back":
          return (async () => {
            const step = stepOf(project, body["step"], ["built", "look", "asks", "ready"]);
            requireIdle(project);
            requireRun(step, body["run"]);
            const text = typeof body["text"] === "string" ? body["text"].trim() : "";
            if (text === "") throw new Error("Write what the builder should know, and try again.");
            const cleanedCopy = requireSaved(project, step, true);
            if (cleanedCopy) {
              await cleanedCopy;
              requireRun(stepOf(project, step.id, ["built", "look", "asks", "ready"]), body["run"]);
            }
            if (!running.has(keyOf(project, step.part))) refuseHeld(project, step.part);
            const back = { ...person, tool: "build-back", step: step.id, text } as const;
            const preview = [...deps.events(project), { ...back, id: "", at: "" }];
            if (stepsOf(plansOf(preview)).get(step.id)?.state !== "ready")
              throw new Error(
                "This step needs fresh approval. Review its plan before sending it back.",
              );
            deps.note(project, back);
            if (!running.has(keyOf(project, step.part)))
              await start(project, stepOf(project, step.id, ["ready"]), true);
            return {};
          })();
        case "build-ok":
          return (async () => {
            const step = stepOf(project, body["step"], ["look"]);
            const run = requireRun(step, body["run"]);
            if (run !== null && (await deps.pages.waits(project, run)) > 0)
              throw new Error(
                "This step is waiting for your answer. Review the build before accepting it.",
              );
            requireRun(stepOf(project, step.id, ["look"]), run);
            requireIdle(project);
            deps.note(project, { ...person, tool: "step-ok", step: step.id });
            await merge(project, step.part);
            next(project);
            return {};
          })();
        default:
          return undefined;
      }
    },
  };
}
