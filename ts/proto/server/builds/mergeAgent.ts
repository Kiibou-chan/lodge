// The agent that merges a built part where git reports a conflict: in the part's working copy it
// merges the folder's branch in, the merging agent resolves what conflicts, lodge checks that no
// conflict marker is left and that the tests pass, commits, and merges the part again. Where any
// of that fails the merge in the working copy is undone and the conflict waits for the author.
import { planOn, plansOf } from "../../shared/plans.ts";
import type { RunNote } from "../../shared/runCosts.ts";
import type { Ran } from "../../shared/sessions.ts";
import type { ChatEvent, Fresh } from "../chats/types.ts";
import { permittedCommand, sandboxOn } from "./approved.ts";
import { runIn } from "./checks/shell.ts";
import { missingWorktreeFile, readWorktreeFile } from "./files.ts";
import { copyPath, endCopyMerge, mergeIntoCopy, serialRepository } from "./git.ts";
import { checkSandbox } from "./gitProcess.ts";
import { type MergeReport, runMerge } from "./mergeRunner.ts";

interface Deps {
  readonly events: (project: string) => readonly ChatEvent[];
  readonly note: (project: string, event: Fresh) => void;
  readonly folder: (project: string) => string | undefined;
  readonly label: (project: string) => string;
  // The command the project's tests run with, where a builder named one.
  readonly tests: (project: string) => Promise<string | null>;
  readonly ran: (project: string) => Ran;
  // A command in place of the model; null runs the model.
  readonly standIn: readonly string[] | null;
  // Notes what the agent's run cost.
  readonly spent: (project: string, run: Omit<RunNote, "id" | "at">) => unknown;
  // Merges the part into the folder's branch again, once the conflict is resolved.
  readonly retry: (project: string, part: string) => Promise<unknown>;
}
const MARKER = /^(<{7}|={7}|>{7})( |$)/mu;

// The prompt the agent is handed: the project, the part, and the files in conflict.
function promptOf(deps: Deps, project: string, part: string, files: readonly string[]) {
  const plan = planOn(plansOf(deps.events(project)), part);
  return [
    `Project: ${deps.label(project)}`,
    `Part: ${plan?.name ?? part}`,
    ...(plan ? ["What the part can do:", ...plan.contract.lines.map((l) => `- ${l.text}`)] : []),
    "",
    "Files in conflict:",
    ...files.map((file) => `- ${file}`),
  ].join("\n");
}

export function mergeAgent(deps: Deps) {
  // The parts the agent worked on, by the folder's commit it merged in, so that a part is not
  // tried twice against the same branch.
  const tried = new Set<string>();
  // Checks what the agent left: no marker in a file in conflict, and the tests pass.
  const checked = async (project: string, part: string, path: string, files: readonly string[]) => {
    for (const file of files) {
      const read = await readWorktreeFile(path, file);
      if (read === null && (await missingWorktreeFile(path, file))) continue;
      if (read === null || read.truncated)
        return `The whole file “${file}” could not be read. Check it by hand.`;
      if (MARKER.test(read.text)) return `Unresolved merge conflict text remains in ${file}.`;
    }
    const command = await deps.tests(project);
    if (command === null) return null;
    const argv = await permittedCommand(project, command, undefined, { part });
    await checkSandbox(project, path);
    const ran = await runIn(path, argv, { isolate: sandboxOn(project) }).catch(
      (error: unknown) => ({
        code: null,
        output: String(error),
      }),
    );
    return ran.code === 0 ? null : `The tests fail after the merge:\n${ran.output}`;
  };
  const resolve = async (project: string, part: string) => {
    const folder = deps.folder(project);
    const path = copyPath(project, part);
    if (folder === undefined) return;
    const started = await mergeIntoCopy(folder, path).catch(() => null);
    if (started === null || tried.has(`${part}\n${started.head}`)) {
      if (started !== null) await serialRepository(folder, () => endCopyMerge(path, false));
      return;
    }
    tried.add(`${part}\n${started.head}`);
    const ran = deps.ran(project);
    const report: MergeReport =
      started.files.length === 0
        ? {
            outcome: "merged",
            text: "git merged it without a conflict.",
            tokens: null,
            dollars: null,
          }
        : await runMerge(
            path,
            promptOf(deps, project, part, started.files),
            ran,
            deps.standIn,
          ).catch((error: unknown) => ({
            outcome: "cannot" as const,
            text: String(error),
            tokens: null,
            dollars: null,
          }));
    if (started.files.length > 0)
      deps.spent(project, {
        kind: "merging",
        plan: part,
        step: null,
        build: null,
        about: part,
        ...(deps.standIn === null ? ran : { model: null, effort: null }),
        tokens: report.tokens,
        dollars: report.dollars,
      });
    const failed =
      report.outcome === "merged" ? await checked(project, part, path, started.files) : null;
    const resolved = report.outcome === "merged" && failed === null;
    if (started.files.length > 0) {
      await serialRepository(folder, () => endCopyMerge(path, resolved));
      deps.note(project, {
        kind: "call",
        by: "session",
        tool: "merge-agent",
        part,
        outcome: resolved ? "resolved" : "cannot",
        text: failed === null ? report.text : `${failed}\n\n${report.text}`,
        files: started.files,
      });
    }
    if (resolved) await deps.retry(project, part);
  };
  return {
    // Told of a conflict git reports in merging a part; the agent starts on it at once.
    conflict(project: string, part: string) {
      void resolve(project, part).catch((error: unknown) => console.error("merging:", error));
    },
  };
}
