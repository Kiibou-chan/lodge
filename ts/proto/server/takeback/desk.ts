// Taking back what was planned and built: what goes with it first, then the taking back with the
// author's choice to keep or discard it, the kept runs, and a planning chat's rewind.
import { createHash } from "node:crypto";
import type { SetBack, TakeBackTarget } from "../../shared/planCalls.ts";
import { takenBackIn } from "../../shared/takeback.ts";
import { registerRepository } from "../builds/gitProcess.ts";
import { changeBuildReview } from "../builds/mutations.ts";
import type { ChatEvent, Fresh } from "../chats/types.ts";
import { branchOperations } from "./branches.ts";
import { type Reach, reachOf } from "./reach.ts";
import { keptRuns, newerThan } from "./runs.ts";

type Body = Readonly<Record<string, unknown>>;
interface Deps {
  readonly events: (project: string) => readonly ChatEvent[];
  readonly note: (project: string, event: Fresh) => void | Promise<void>;
  readonly folder: (project: string) => string | undefined;
  readonly builds: {
    // Stops the builder of a part, and answers with the step it worked on.
    readonly halt: (project: string, part: string) => readonly { readonly step: string }[];
    readonly stopForTakeBack?: (
      project: string,
      part: string,
    ) => Promise<readonly { step: string }[]>;
    readonly withIdle?: <T>(
      project: string,
      task: () => Promise<T>,
      requireStopped?: boolean,
    ) => Promise<T>;
    readonly build: (project: string, step: string) => Promise<void>;
  };
  readonly chats: {
    // Whether a session works in the chat of one of these plans.
    readonly busy: (project: string, threads: readonly string[]) => boolean;
    // Takes back the records a plan's chat added from the event at `from` on, and answers why
    // each record that stays could not be taken back.
    readonly undoRecords: (
      project: string,
      thread: string,
      from: number,
    ) => Promise<readonly string[]>;
    // Lets a plan's chat go on after something of it was taken back: its turns from the event at
    // `from` on are forgotten, every one where it is 0, and a turn starts where `start` says so.
    readonly restart: (project: string, thread: string, from: number, start: boolean) => void;
  };
}
const person = { kind: "call", by: "person" } as const;
const KINDS = ["build", "look", "row", "decision", "contract", "plan", "shape", "planning"];

function targetOf(body: Body): TakeBackTarget {
  const what = body["what"] as Record<string, unknown> | undefined;
  const kind = String(what?.["kind"]);
  const id = (name: string) => String(what?.[name] ?? "");
  if (!KINDS.includes(kind)) throw new Error("This cannot be taken back. Reload the page.");
  if (kind === "build" || kind === "look" || kind === "row")
    return { kind, step: id("step") } as TakeBackTarget;
  if (kind === "decision") return { kind, decision: id("decision") };
  return { kind, of: id("of") } as TakeBackTarget;
}

export function takeBackDesk(deps: Deps, branches = branchOperations()) {
  const { clearRefs, restoreBranches, setBackBranches } = branches;
  const idle = <T>(project: string, task: () => Promise<T>, requireStopped = false) =>
    deps.builds.withIdle ? deps.builds.withIdle(project, task, requireStopped) : task();
  const tokenOf = async (project: string, target: TakeBackTarget, found: Reach) => {
    const folder = deps.folder(project);
    const heads =
      folder === undefined || found.branches.length === 0
        ? []
        : await branches.heads(folder, found.branches);
    const token = createHash("sha256")
      .update(JSON.stringify([project, target, folder, found.events, found.branches, heads]))
      .digest("hex");
    return { token, heads };
  };
  const reach = async (project: string, target: TakeBackTarget) => {
    const folder = deps.folder(project);
    if (folder) await registerRepository(folder, project);
    return reachOf(deps.events(project), target, folder, branches.parent);
  };
  // Takes back what a reach names: the builders on it stop, its branches are set back, and one
  // call notes it. Answers with that call's ID.
  const apply = async (
    project: string,
    target: TakeBackTarget,
    found: Reach,
    keep: boolean,
    heads: readonly string[] = [],
  ) => {
    if (found.refused !== null) throw new Error(found.refused);
    // A rewind stops its chat's turn itself.
    const planned = !["build", "look", "rewind"].includes(target.kind);
    if (planned && deps.chats.busy(project, found.threads))
      throw new Error(
        "A session is working on this plan. Wait until its turn has ended, then take it back.",
      );
    // A builder stops where its step is taken back or its part's branch is set back; one on a
    // step that stays is noted as stopped.
    const halt = async () => {
      for (const part of found.parts)
        for (const { step } of await (deps.builds.stopForTakeBack?.(project, part) ??
          deps.builds.halt(project, part)))
          if (!found.steps.includes(step))
            deps.note(project, { ...person, tool: "build-stop", step });
    };
    const record = (branches: readonly SetBack[]) =>
      deps.note(project, {
        ...person,
        tool: "take-back",
        what: target,
        plan: found.plan,
        text: found.what,
        also: found.also,
        events: found.events,
        keep,
        branches,
      });
    if (found.branches.length === 0) {
      await halt();
      await record([]);
    } else {
      const folder = deps.folder(project);
      if (folder === undefined)
        throw new Error("This project has no folder. Choose one in Settings.");
      await setBackBranches(
        folder,
        found.branches.map((branch, index) => ({ ...branch, expected: heads[index] })),
        keep,
        record,
        halt,
      );
    }
  };
  // What "Run again" starts once something is taken back.
  const again = (project: string, target: TakeBackTarget, plan: string) => {
    if (target.kind === "build") return deps.builds.build(project, target.step);
    if (target.kind === "look") return Promise.resolve();
    deps.chats.restart(project, plan, target.kind === "planning" ? 0 : Infinity, true);
    return Promise.resolve();
  };
  const runOf = (project: string, id: unknown) => {
    const run = takenBackIn(deps.events(project)).runs.get(String(id));
    if (run?.state !== "kept")
      throw new Error("This earlier run is no longer kept. Reload the page.");
    return run;
  };
  const changing = new Map<string, Promise<unknown>>();
  const change = <T>(project: string, run: () => Promise<T>) => {
    const pending = (changing.get(project) ?? Promise.resolve()).then(
      () => changeBuildReview(project, run),
      () => changeBuildReview(project, run),
    );
    changing.set(project, pending);
    return pending.finally(() => {
      if (changing.get(project) === pending) changing.delete(project);
    });
  };
  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      const project = body["project"] as string;
      switch (operation) {
        case "takeback-preview":
          return (async () => {
            const target = targetOf(body);
            const found = await reach(project, target);
            return {
              what: found.what,
              also: found.also,
              branches: found.branches.map(({ branch }) => branch),
              refused: found.refused,
              token: (await tokenOf(project, target, found)).token,
            };
          })();
        case "takeback":
          return change(project, async () => {
            const target = targetOf(body);
            const found = await idle(project, async () => {
              const affected = await reach(project, target);
              const { token, heads } = await tokenOf(project, target, affected);
              if (body["token"] !== token)
                throw new Error(
                  "What goes with this has changed. Review it again before taking it back.",
                );
              await apply(project, target, affected, body["keep"] === true, heads);
              return affected;
            });
            if (body["again"] === true) await again(project, target, found.plan);
            return {};
          });
        case "takeback-runs":
          return Promise.resolve(
            keptRuns(deps.events(project)).map(({ id, at, what, plan, text, also, branches }) => ({
              id,
              at,
              what,
              plan,
              text,
              also,
              commits: branches.length > 0,
            })),
          );
        case "takeback-bring":
          return change(project, () =>
            idle(
              project,
              async () => {
                const run = runOf(project, body["run"]);
                const newer = newerThan(deps.events(project), run);
                if (newer)
                  throw new Error(
                    "Something of this run was planned or built again since. Take that back first, then bring this run back.",
                  );
                const record = () =>
                  deps.note(project, { ...person, tool: "bring-back", run: run.id });
                if (run.branches.some(({ ref }) => ref !== null)) {
                  const folder = deps.folder(project);
                  if (folder === undefined)
                    throw new Error("This project has no folder. Choose one in Settings.");
                  await registerRepository(folder, project);
                  await restoreBranches(folder, run.branches, record);
                } else await record();
                return {};
              },
              true,
            ),
          );
        case "takeback-discard":
          return change(project, async () => {
            const run = runOf(project, body["run"]);
            const folder = deps.folder(project);
            const written = deps.note(project, { ...person, tool: "discard", run: run.id });
            await written;
            if (folder !== undefined && written !== undefined)
              await clearRefs(
                folder,
                run.branches.flatMap(({ ref }) => (ref === null ? [] : [ref])),
              );
            return {};
          });
        case "takeback-rewind":
          return change(project, () =>
            idle(project, async () => {
              const thread = String(body["thread"]);
              const from = String(body["to"]);
              const events = deps.events(project);
              const at = events.findIndex((event) => event.id === from);
              const entry = events[at];
              if (entry === undefined || entry.by !== "person" || entry.thread !== thread)
                throw new Error(
                  "The chat cannot go back to this point. Reload the page and try again.",
                );
              const target = { kind: "rewind", thread, from } as const;
              const found = await reach(project, target);
              if (found.refused !== null) throw new Error(found.refused);
              await apply(project, target, found, false);
              deps.chats.restart(project, thread, at, false);
              const stayed = await deps.chats.undoRecords(project, thread, at);
              return {
                stayed,
                text: entry.kind === "message" ? entry.text : "",
                answers: entry.kind === "call" && entry.tool === "respond" ? entry.answers : [],
              };
            }),
          );
        default:
          return undefined;
      }
    },
  };
}
