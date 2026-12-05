// The requests of builds to run a command, to use a Git repository, or to run without the
// sandbox, as items of the waiting list.
import type { PartWait } from "../../shared/partWaits.ts";
import { planningOf } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import type { BuildPermission } from "../builds/approved.ts";
import type { ChatEvent } from "../chats/types.ts";

const QUESTIONS: Readonly<Record<BuildPermission["kind"], string>> = {
  command: "A build asks to run a command",
  repository: "A build asks to use a Git repository",
  sandbox: "The build sandbox could not start",
};

export function permissionWaits(
  project: string,
  requests: readonly BuildPermission[],
  events: readonly ChatEvent[] = [],
): readonly PartWait[] {
  const names = planningOf(visible(events)).names;
  return requests.map((each) => {
    const title = each.part === undefined ? undefined : names.get(each.part);
    return {
      kind: "part",
      what: "permission",
      id: `permission-${each.id}`,
      project,
      question: QUESTIONS[each.kind],
      options: [],
      about: each.part !== undefined && title !== undefined ? { id: each.part, title } : null,
      task: null,
      by: "claude-code",
      at: each.at,
      answers: [],
      plan: null,
      build:
        each.step !== undefined && each.run !== undefined
          ? { step: each.step, run: each.run }
          : null,
    };
  });
}
