// What git keeps of a part's building, read from the chat's list: the branch of a part, merging it
// into the folder's branch once the part is built, and the changes of a step.
import { isCall } from "../../shared/planCalls.ts";
import { planOn, plansOf, stepsOf } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import type { ChatEvent, Fresh } from "../chats/types.ts";
import { changesOf, hasMerged, mergeBranch } from "./git.ts";

interface Deps {
  readonly events: (project: string) => readonly ChatEvent[];
  readonly note: (project: string, event: Fresh) => void;
  readonly folder: (project: string) => string | undefined;
  // The merging agent, which a later piece adds: it is told of a conflict git reports. Without it
  // the conflict waits for the author.
  readonly conflict?: (project: string, part: string) => void;
}
type Built = Extract<ChatEvent, { tool: "built" }>;

// The commits of the steps of a project, in the order they were made.
const commitsOf = (events: readonly ChatEvent[]) =>
  visible(events).filter(
    (event): event is Built & { commit: string; branch: string } =>
      isCall(event, "built") && event.commit !== undefined && event.branch !== undefined,
  );

export function merging(deps: Deps) {
  // The branch a part is built on, where a step of it was committed.
  const branchOf = (project: string, part: string) => {
    const steps = stepsOf(plansOf(deps.events(project)));
    return commitsOf(deps.events(project)).findLast((each) => steps.get(each.step)?.part === part)
      ?.branch;
  };
  // Merges a part into the folder's branch once its last step is built and nothing of it waits
  // for the author, unless the folder's branch has it already.
  const mergeIfDone = async (project: string, part: string, again = false) => {
    const folder = deps.folder(project);
    const plan = planOn(plansOf(deps.events(project)), part);
    const branch = branchOf(project, part);
    if (folder === undefined || plan?.state !== "built" || branch === undefined) return;
    if (await hasMerged(folder, branch)) return;
    const stopped = visible(deps.events(project)).findLast(
      (event) => isCall(event, "merge") && event.part === part,
    );
    // A merge that stopped is tried again only on her word.
    if (!again && stopped && isCall(stopped, "merge") && stopped.outcome !== "merged") return;
    const merged = await mergeBranch(folder, branch, `Merge part “${plan.name}”`);
    deps.note(project, { kind: "call", by: "session", tool: "merge", part, branch, ...merged });
    if (merged.outcome === "conflict") deps.conflict?.(project, part);
  };
  return {
    mergeIfDone,
    // The last merge of each part where it stopped, with git's words, the files in conflict, and
    // what the merging agent said of it since.
    stopped(project: string) {
      const last = new Map<string, Extract<ChatEvent, { tool: "merge" }>>();
      const agent = new Map<string, { readonly text: string }>();
      for (const event of visible(deps.events(project)))
        if (isCall(event, "merge")) {
          last.set(event.part, event);
          agent.delete(event.part);
        } else if (isCall(event, "merge-agent") && event.outcome === "cannot")
          agent.set(event.part, { text: event.text });
      return [...last.values()]
        .filter((each) => each.outcome !== "merged")
        .map(({ part, outcome, text, files }) => ({
          part,
          outcome,
          text,
          files,
          agent: agent.get(part) ?? null,
        }));
    },
    // The files and the unified diff of each commit of a step, oldest first.
    async changes(project: string, step: string) {
      const folder = deps.folder(project);
      if (folder === undefined) throw new Error("This project has no folder.");
      const own = commitsOf(deps.events(project)).filter((each) => each.step === step);
      return Promise.all(
        own.map(async (each) => ({
          commit: each.commit,
          branch: each.branch,
          at: each.at,
          ...(await changesOf(folder, each.commit)),
        })),
      );
    },
  };
}
