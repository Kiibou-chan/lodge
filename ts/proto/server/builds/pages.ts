// A build's page and what a builder adds to it: the journal of each build, its view, the author's
// answers to what waits, and running what the builder built.
import { join } from "node:path";
import type { Fresh } from "../../shared/build.ts";
import { isCall } from "../../shared/planCalls.ts";
import { planningOf, plansOf, stepsOf } from "../../shared/plans.ts";
import { builderCall, type CallDeps, lastSaid, stepOfRun } from "./calls.ts";
import { earlierTestsOf } from "./checks/context.ts";
import { runIn } from "./checks/shell.ts";
import { BUILDER_MODEL } from "./runner.ts";
import { projectStarts } from "./starts.ts";
import { buildView, type Seen } from "./view.ts";

type Body = Readonly<Record<string, unknown>>;
interface Deps extends CallDeps {
  // Sends a step back to a builder with the author's words, and accepts a step she looked at.
  readonly back: (project: string, step: string, text: string) => Promise<unknown>;
  readonly ok: (project: string, step: string) => Promise<unknown>;
}

// The waiting things an answer of the author is about.
const itemsOf = (body: Body): readonly string[] =>
  Array.isArray(body["items"]) ? body["items"].map(String) : [];
// What a note sent back is about: the one thing quoted, or each of several on its own line.
const aboutWords = (items: readonly { readonly text: string }[]): string =>
  items.length === 1
    ? `About “${items[0]?.text ?? ""}”`
    : `About these ${items.length}:\n${items.map((item) => `- ${item.text}`).join("\n")}\nThe note for all of them`;

// What a builder is doing, as the page's live line says it.
export function doingOf(entry: Fresh): string | null {
  switch (entry.kind) {
    case "read":
      return `Reading ${entry.path}`;
    case "write":
      return `Writing ${entry.path}`;
    case "search":
      return `Searching for ${entry.path}`;
    case "command":
      return `Running ${entry.command.split("\n")[0]?.slice(0, 80) ?? ""}`;
    default:
      return null;
  }
}

export function buildPages(deps: Deps) {
  const { journal } = deps;
  const starts = projectStarts();
  // What each build's builder did last, while it runs.
  const doing = new Map<string, string>();
  // What the chat says of a build: its step, when it began, and how it ended.
  const chatOf = (project: string, run: string) => {
    const events = deps.events(project);
    const at = events.findIndex((event) => event.id === run);
    const began = events[at];
    if (!began || !isCall(began, "build")) throw new Error("This build is no longer in the chat.");
    const end = events
      .slice(at + 1)
      .find(
        (event) =>
          (isCall(event, "built") || isCall(event, "build-stop") || isCall(event, "build")) &&
          "step" in event &&
          event.step === began.step,
      );
    return { began, end };
  };
  const seenOf = async (project: string, run: string): Promise<Seen> => {
    await journal.load(project);
    const { began, end } = chatOf(project, run);
    const entries = journal.of(project, run);
    const plans = plansOf(deps.events(project));
    const step = stepsOf(plans).get(began.step);
    const plan = plans.find((each) => each.of === step?.under);
    const shape = (plan?.shape.files ?? []).flatMap((file) =>
      file.things.some((thing) => thing.step === began.step) ? [file.path] : [],
    );
    const folder = deps.folder(project, began.step) ?? "";
    const written = entries.flatMap((entry) => (entry.kind === "write" ? [entry.path] : []));
    const lines = new Map(
      await Promise.all(
        [...new Set(written)].map(async (path) => {
          const file = Bun.file(join(folder, path));
          const count = (await file.exists()) ? (await file.text()).split("\n").length : null;
          return [path, count] as const;
        }),
      ),
    );
    const built = end && isCall(end, "built") ? end : null;
    const starting = lastSaid(journal.all(project), "starts-with");
    return {
      run,
      entries,
      step: { id: began.step, name: step?.name ?? "", plan: plan?.name ?? "" },
      began: began.at,
      ended: built
        ? {
            at: built.at,
            outcome: built.outcome,
            text: built.text,
            branch: "branch" in built && typeof built.branch === "string" ? built.branch : null,
          }
        : null,
      stopped: end !== undefined && built === null,
      doing: doing.get(run) ?? "Starting",
      shape,
      lines,
      starts: starting ? { command: starting.command, address: starting.address } : null,
      running: starts.state(project),
      hers: (area) => deps.checks.areaOwner(project, area) === "author",
      records: await Promise.all(
        (step?.records ?? []).map(async (id) => ({ id, text: await deps.statement(project, id) })),
      ),
      rules: deps.rules(project),
      earlierTests: earlierTestsOf(journal.all(project), began.step),
    };
  };
  // What of a build waits for the author once it ends.
  const waiting = async (project: string, run: string) => {
    const seen = await seenOf(project, run);
    const ended = { at: "", outcome: "built" as const, text: "", branch: null };
    return buildView({ ...seen, ended, stopped: false }).waiting;
  };
  const waits = async (project: string, run: string) => (await waiting(project, run)).length;
  // The author answered the last thing that waited: a step she does not look at herself is built.
  const settle = async (project: string, run: string) => {
    if ((await waits(project, run)) > 0) return;
    const planning = planningOf(deps.events(project));
    const step = stepsOf(planning.plans).get(stepOfRun(journal.of(project, run)) ?? "");
    if (step?.state === "look" && !step.look && !planning.waits(step.part).includes("step"))
      await deps.ok(project, step.id);
  };
  const folderOf = (project: string, step?: string) => {
    const folder = deps.folder(project, step);
    if (folder === undefined)
      throw new Error("This project has no folder. Choose one in Settings.");
    return folder;
  };
  return {
    began: (project: string, run: string, step: string) =>
      journal.add(project, run, { kind: "began", step, model: BUILDER_MODEL }),
    heard(project: string, run: string, entry: Fresh) {
      const now = doingOf(entry);
      if (now !== null) doing.set(run, now);
      void journal.add(project, run, entry);
    },
    waits,
    waiting,
    // What a builder is told beside its step: the rules for code, and how the project is tested.
    async brief(project: string): Promise<readonly string[]> {
      await journal.load(project);
      const tests = lastSaid(journal.all(project), "tests-with");
      return [
        "",
        "The rules for code of this project:",
        ...deps.rules(project).map((rule) => `- ${rule.text} (${rule.why})`),
        "",
        tests
          ? `The tests run with: ${tests.command}`
          : "No test command is known yet; name it with tests-with.",
      ];
    },
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      const project = String(body["project"]);
      const run = String(body["run"]);
      switch (operation) {
        case "build-call":
          if (body["tool"] === "checkpoint") doing.set(run, "Checking the work at a checkpoint");
          return builderCall(deps, body);
        case "build-view":
          return seenOf(project, run).then(buildView);
        case "build-keep":
          return (async () => {
            for (const item of itemsOf(body))
              await journal.add(project, run, { kind: "kept", item });
            await settle(project, run);
            return {};
          })();
        case "build-send":
          return (async () => {
            const text = typeof body["text"] === "string" ? body["text"].trim() : "";
            if (text === "") throw new Error("Write what the builder should know, and try again.");
            const view = buildView(await seenOf(project, run));
            const asked = itemsOf(body);
            const items = view.waiting.filter((each) => asked.includes(each.id));
            if (items.length === 0 || items.length < asked.length)
              throw new Error("This has been answered already. Reload the page.");
            for (const item of items)
              await journal.add(project, run, { kind: "sent", item: item.id, text });
            await deps.back(project, view.step.id, `${aboutWords(items)}: ${text}`);
            return {};
          })();
        case "build-try":
          return (async () => {
            const view = buildView(await seenOf(project, run));
            const shows = view.result?.shows;
            const tests = lastSaid(journal.all(project), "tests-with")?.command;
            const command = shows?.kind === "command" ? shows.command : tests;
            if (!command) throw new Error("The builder named no command to run it with.");
            return { command, ...(await runIn(folderOf(project, view.step.id), command)) };
          })();
        case "project-start":
          return (async () => {
            await journal.load(project);
            const starting = lastSaid(journal.all(project), "starts-with");
            if (!starting) throw new Error("No builder has said how this project starts.");
            starts.start(project, folderOf(project), starting.command, starting.address);
            return {};
          })();
        case "project-stop":
          starts.stop(project);
          return Promise.resolve({});
        default:
          return undefined;
      }
    },
  };
}
export type BuildPages = ReturnType<typeof buildPages>;
