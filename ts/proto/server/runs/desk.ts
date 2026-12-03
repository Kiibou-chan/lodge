// What every run of a project ran with and cost, read by one operation for a project, a plan, a
// step, or a build. Builders and judges are read from the build's journal; turns, checks of what
// a session wrote, and merges are noted here as they end.
import type { RunNote, RunRead, RunsRead } from "../../shared/runCosts.ts";
import type { Ran } from "../../shared/sessions.ts";
import type { BuildJournal } from "../builds/journal.ts";
import type { Said } from "../chats/stream.ts";
import type { ChatEvent } from "../chats/types.ts";
import { journalRuns, placesOf } from "./derive.ts";
import type { RunKeep } from "./keep.ts";

type Body = Readonly<Record<string, unknown>>;
interface Deps {
  readonly keep: RunKeep;
  readonly journal: BuildJournal;
  readonly events: (project: string) => readonly ChatEvent[];
}
// A turn as a chat starts it: what it ran with, and when its process ended.
interface Started {
  readonly ran: Ran;
  readonly ended: Promise<unknown>;
}
type End = Extract<Said, { kind: "end" }>;
const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

export function runDesk(deps: Deps) {
  const note = (project: string, run: Omit<RunNote, "id" | "at">) =>
    deps.keep.add(project, run).catch((error: unknown) => console.error("runs:", error));
  const read = async (project: string, body: Body): Promise<RunsRead> => {
    const events = deps.events(project);
    const [kept] = await Promise.all([deps.keep.load(project), deps.journal.load(project)]);
    const places = placesOf(events);
    const all: RunRead[] = [...kept, ...journalRuns(deps.journal.all(project), events)]
      .map((run) => {
        const plan = run.plan ?? (run.step === null ? null : places.above(run.step));
        return { ...run, plan, part: plan === null ? null : places.partOf(plan) };
      })
      .sort((a, b) => a.at.localeCompare(b.at));
    const [plan, step, build] = [text(body["plan"]), text(body["step"]), text(body["build"])];
    const runs = all.filter(
      (run) =>
        (plan === null || places.within(run.plan, plan)) &&
        (step === null || run.step === step) &&
        (build === null || run.build === build),
    );
    return { runs, names: Object.fromEntries(places.names) };
  };
  return {
    read,
    note,
    // Starts a turn of a chat's session through `start`, and notes it once its process ends with
    // what its stream's end said it cost.
    async turn<T extends Started>(
      project: string,
      thread: string | null,
      heard: (said: Said) => void,
      start: (heard: (said: Said) => void) => Promise<T>,
    ): Promise<T> {
      let end: End | null = null;
      const turn = await start((said) => {
        if (said.kind === "end") end = said;
        heard(said);
      });
      void turn.ended.then(() => {
        const ended = end as End | null;
        void note(project, {
          kind: thread === null ? "chat" : "planning",
          plan: thread,
          step: null,
          build: null,
          about: null,
          ...turn.ran,
          tokens: ended?.tokens ?? null,
          dollars: ended?.cost ?? null,
        });
      });
      return turn;
    },
    // One question a check of what a session wrote put to a model.
    checked(
      project: string | null,
      ran: Ran | null,
      asked: { readonly tokens?: number | null; readonly dollars?: number | null },
    ) {
      if (project === null) return;
      void note(project, {
        kind: "checking",
        plan: null,
        step: null,
        build: null,
        about: null,
        model: ran?.model ?? null,
        effort: ran?.effort ?? null,
        tokens: asked.tokens ?? null,
        dollars: asked.dollars ?? null,
      });
    },
    moved: (from: string, to: string) => deps.keep.move(from, to),
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      if (operation === "runs-read") return read(String(body["project"]), body);
      return undefined;
    },
  };
}
