// A build's page and what a builder adds to it: the journal of each build, its view, the author's
// answers to what waits, and running what the builder built.

import { realpath } from "node:fs/promises";
import { relative } from "node:path";
import type { Fresh } from "../../shared/build.ts";
import { latestBuild } from "../../shared/latestBuild.ts";
import { isCall } from "../../shared/planCalls.ts";
import { planningOf, plansOf, stepsOf } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import { approvedCommand, permittedCommand, sandboxOn } from "./approved.ts";
import { builderCall, type CallDeps, lastSaid, stepOfRun } from "./calls.ts";
import { requireBuild } from "./capabilities.ts";
import { earlierTestsOf } from "./checks/context.ts";
import { runIn } from "./checks/shell.ts";
import { isOutside, readWorktreeFile } from "./files.ts";
import { copyPath } from "./git.ts";
import { checkSandbox, WORKTREES } from "./gitProcess.ts";
import { changeBuildReview } from "./mutations.ts";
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

const commandRuntime = { projectStarts, permittedCommand, checkSandbox, runIn };

export function buildPages(deps: Deps, runtime = commandRuntime) {
  const { journal } = deps;
  const starts = runtime.projectStarts();
  // What each build's builder did last, while it runs.
  const doing = new Map<string, string>();
  // What the chat says of a build: its step, when it began, and how it ended.
  const chatOf = (project: string, run: string, current: boolean) => {
    const all = deps.events(project);
    const events = current ? visible(all) : all;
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
  const seenOf = async (project: string, run: string, current = false): Promise<Seen> => {
    if (!/^[a-z0-9][a-z0-9-]*$/u.test(project))
      throw new Error(
        "Lodge has no project with this name. Choose a project from the list and try again.",
      );
    const { began, end } = chatOf(project, run, current);
    await journal.load(project);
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
          const file = await readWorktreeFile(folder, path);
          const count = file === null || file.truncated ? null : file.text.split("\n").length;
          return [path, count] as const;
        }),
      ),
    );
    const built = end && isCall(end, "built") ? end : null;
    const starting = lastSaid(journal.all(project), "starts-with");
    const startsWith = starting && {
      command: starting.command,
      address: starting.address,
      at: starting.at,
    };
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
      starts: startsWith,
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
  const worktreeOf = async (project: string, step: string) => {
    const folder = folderOf(project, step);
    if (runtime !== commandRuntime) return folder;
    const part = stepsOf(plansOf(deps.events(project))).get(step)?.part;
    if (part !== undefined && folder === copyPath(project, part)) {
      const [root, path] = await Promise.all([realpath(WORKTREES), realpath(folder)]);
      if (root !== path && !isOutside(relative(root, path))) return path;
    }
    throw new Error("This build has no working copy. Build the step again to run its command.");
  };
  const review = async (project: string, run: string, requested: ReadonlySet<string>) => {
    const { began } = chatOf(project, run, true);
    const step = stepsOf(plansOf(deps.events(project))).get(began.step);
    if (step && latestBuild(step) !== run)
      throw new Error("This build has changed. Reload the page and try again.");
    const seen = await seenOf(project, run, true);
    chatOf(project, run, true);
    const current = stepsOf(plansOf(deps.events(project))).get(began.step);
    if (current && latestBuild(current) !== run)
      throw new Error("This build has changed. Reload the page and try again.");
    const view = buildView({ ...seen, entries: journal.of(project, run) });
    const items = view.waiting.filter((item) => requested.has(item.id));
    if (items.length === 0 || items.length !== requested.size)
      throw new Error("These findings are no longer waiting. Reload the page.");
    return { view, items };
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
      const proposed = lastSaid(journal.all(project), "tests-with");
      const tests = approvedCommand(project, "tests", proposed?.command);
      return [
        "",
        "The rules for code of this project:",
        ...deps.rules(project).map((rule) => `- ${rule.text} (${rule.why})`),
        "",
        tests
          ? `The approved test command is: ${tests.join(" ")}`
          : proposed === null
            ? "No test command has been proposed yet. Propose one with `tests-with`."
            : `The proposed test command is waiting for the author's approval: ${proposed.command}. Continue with the step; lodge runs the tests once it is approved.`,
      ];
    },
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      const project = String(body["project"]);
      const run = String(body["run"]);
      switch (operation) {
        case "build-call":
          return (async () => {
            requireBuild(project, run, body["token"]);
            if (body["tool"] === "checkpoint") doing.set(run, "Checking the work at a checkpoint");
            return builderCall(deps, body);
          })();
        case "build-view":
          return seenOf(project, run).then(buildView);
        case "build-keep":
          return changeBuildReview(project, async () => {
            const { items } = await review(project, run, new Set(itemsOf(body)));
            for (const item of items)
              await journal.add(project, run, { kind: "kept", item: item.id });
            await settle(project, run);
            return {};
          });
        case "build-send":
          return changeBuildReview(project, async () => {
            const text = typeof body["text"] === "string" ? body["text"].trim() : "";
            if (text === "") throw new Error("Write what the builder should know, and try again.");
            const { view, items } = await review(project, run, new Set(itemsOf(body)));
            for (const item of items)
              await journal.add(project, run, { kind: "sent", item: item.id, text });
            await deps.back(project, view.step.id, `${aboutWords(items)}: ${text}`);
            return {};
          });
        case "build-try":
          return (async () => {
            const view = buildView(await seenOf(project, run));
            const shows = view.result?.shows;
            const command =
              shows?.kind === "command"
                ? shows.command
                : lastSaid(journal.all(project), "tests-with")?.command;
            if (!command)
              throw new Error("No command is available. Reload the build and check its result.");
            const folder = await worktreeOf(project, view.step.id);
            const argv = await runtime.permittedCommand(project, command, undefined, {
              step: view.step.id,
              run,
            });
            await runtime.checkSandbox(project, folder);
            return {
              command,
              ...(await runtime.runIn(folder, argv, { isolate: sandboxOn(project) })),
            };
          })();
        case "project-start":
          return (async () => {
            await journal.load(project);
            const requested = () => {
              const entry = lastSaid(journal.all(project), "starts-with");
              if (
                entry === null ||
                entry.command !== body["command"] ||
                entry.address !== body["address"] ||
                entry.at !== body["at"]
              )
                throw new Error(
                  "The start command has changed. Reload the build before starting it.",
                );
              return entry;
            };
            const starting = requested();
            const { began } = chatOf(project, run, true);
            const folder = await worktreeOf(project, began.step);
            const argv = await runtime.permittedCommand(project, starting.command, undefined, {
              step: began.step,
              run,
            });
            await runtime.checkSandbox(project, folder, undefined, true);
            requested();
            chatOf(project, run, true);
            starts.start(project, folder, argv, starting.address, sandboxOn(project));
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
