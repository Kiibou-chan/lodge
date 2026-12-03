// Taking back what was planned and built: what goes with it first, then the taking back with the
// author's choice to keep or discard it, the kept runs, and a planning chat's rewind.
import type { SetBack, TakeBackTarget } from "../../shared/planCalls.ts";
import { takenBackIn } from "../../shared/takeback.ts";
import { bringBack, dropKept, setBack } from "../builds/git.ts";
import type { ChatEvent, Fresh } from "../chats/types.ts";
import { type Reach, reachOf } from "./reach.ts";
import { keptRuns, newerThan } from "./runs.ts";

type Body = Readonly<Record<string, unknown>>;
interface Deps {
  readonly events: (project: string) => readonly ChatEvent[];
  readonly note: (project: string, event: Fresh) => void;
  readonly folder: (project: string) => string | undefined;
  readonly builds: {
    // Stops the builder of a part, and answers with the step it worked on.
    readonly halt: (project: string, part: string) => readonly { readonly step: string }[];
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

export function takeBackDesk(deps: Deps) {
  const reach = (project: string, target: TakeBackTarget) =>
    reachOf(deps.events(project), target, deps.folder(project));
  // Takes back what a reach names: the builders on it stop, its branches are set back, and one
  // call notes it. Answers with that call's ID.
  const apply = async (project: string, target: TakeBackTarget, found: Reach, keep: boolean) => {
    if (found.refused !== null) throw new Error(found.refused);
    // A rewind stops its chat's turn itself.
    const planned = !["build", "look", "rewind"].includes(target.kind);
    if (planned && deps.chats.busy(project, found.threads))
      throw new Error(
        "A session is working on this plan. Wait until its turn has ended, then take it back.",
      );
    // A builder stops where its step is taken back or its part's branch is set back; one on a
    // step that stays is noted as stopped.
    for (const part of found.parts)
      for (const { step } of deps.builds.halt(project, part))
        if (!found.steps.includes(step))
          deps.note(project, { ...person, tool: "build-stop", step });
    const folder = deps.folder(project);
    const branches: SetBack[] = [];
    for (const { part, branch, to } of found.branches) {
      const ref = keep ? `refs/lodge/kept/${part}/${Date.now()}` : null;
      const from = await setBack(folder as string, branch, to, ref);
      branches.push({ part, branch, from, to, ref });
    }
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
  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      const project = body["project"] as string;
      switch (operation) {
        case "takeback-preview":
          return reach(project, targetOf(body)).then(({ what, also, branches, refused }) => ({
            what,
            also,
            branches: branches.map(({ branch }) => branch),
            refused,
          }));
        case "takeback":
          return (async () => {
            const target = targetOf(body);
            const found = await reach(project, target);
            await apply(project, target, found, body["keep"] === true);
            if (body["again"] === true) await again(project, target, found.plan);
            return {};
          })();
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
          return (async () => {
            const run = runOf(project, body["run"]);
            const newer = newerThan(deps.events(project), run);
            if (newer)
              throw new Error(
                "Something of this run was planned or built again since. Take that back first, then bring this run back.",
              );
            const folder = deps.folder(project) as string;
            for (const { branch, to, ref } of run.branches) {
              if (ref === null) continue;
              const why = await bringBack(folder, branch, to, ref);
              if (why !== null) throw new Error(why);
            }
            deps.note(project, { ...person, tool: "bring-back", run: run.id });
            return {};
          })();
        case "takeback-discard":
          return (async () => {
            const run = runOf(project, body["run"]);
            const folder = deps.folder(project);
            for (const { ref } of run.branches)
              if (ref !== null && folder !== undefined) await dropKept(folder, ref);
            deps.note(project, { ...person, tool: "discard", run: run.id });
            return {};
          })();
        case "takeback-rewind":
          return (async () => {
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
            deps.chats.restart(project, thread, at, false);
            const stayed = await deps.chats.undoRecords(project, thread, at);
            await apply(project, target, found, false);
            return {
              stayed,
              text: entry.kind === "message" ? entry.text : "",
              answers: entry.kind === "call" && entry.tool === "respond" ? entry.answers : [],
            };
          })();
        default:
          return undefined;
      }
    },
  };
}
