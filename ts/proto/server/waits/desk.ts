// The waiting list as the page reads it: the old workflow's go and flag on the task of a part
// planned in a planning chat left out, each proposal named by its part, and what waits in the
// chats and the builds added.
import type { Waiting } from "../../shared/build.ts";
import type { PartWait } from "../../shared/partWaits.ts";
import { isCall } from "../../shared/planCalls.ts";
import { planningOf } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import type { BuildPermission } from "../builds/approved.ts";
import type { ChatEvent } from "../chats/types.ts";
import { partWaitsIn, stepsToRead } from "./items.ts";
import { permissionWaits } from "./permissions.ts";

interface Deps {
  readonly projects: () => readonly string[];
  readonly events: (project: string) => readonly ChatEvent[];
  readonly waiting: (project: string, run: string) => Promise<readonly Waiting[]>;
  readonly permissions: (project: string) => readonly BuildPermission[];
  // Whether the build of a project runs without the author.
  readonly without: (project: string) => boolean;
}
// An item of the list as the other sources send it.
type Item = Readonly<Record<string, unknown>> & { readonly at: string };

const taskOf = (item: Item) => {
  const task = item["task"];
  return typeof task === "object" && task !== null && "id" in task ? String(task.id) : null;
};

export function waitDesk(deps: Deps) {
  // The tasks the planning chats made for the parts they plan.
  const planned = (project: string) =>
    new Set(
      deps.events(project).flatMap((event) => (isCall(event, "part-plan") ? [event.task] : [])),
    );
  const named = (item: Item): Item => {
    if (item["kind"] !== "proposal" || typeof item["thread"] !== "string") return item;
    const planning = planningOf(visible(deps.events(String(item["project"]))));
    const name = planning.names.get(item["thread"]);
    return name === undefined ? item : { ...item, about: { id: item["thread"], title: name } };
  };
  const partWaits = async (project: string): Promise<readonly PartWait[]> => {
    const events = deps.events(project);
    const runs = stepsToRead(planningOf(visible(events))).map(({ run }) => run);
    const waiting = new Map(
      await Promise.all(runs.map(async (run) => [run, await deps.waiting(project, run)] as const)),
    );
    return [
      ...partWaitsIn(project, events, waiting, deps.without(project)),
      ...permissionWaits(project, deps.permissions(project), events),
    ];
  };
  return {
    async list(items: readonly Item[]): Promise<readonly Item[]> {
      const projects = deps.projects();
      const tasks = new Map(projects.map((project) => [project, planned(project)]));
      const kept = items
        .filter(
          (item) =>
            !(
              (item["kind"] === "go" || item["kind"] === "flag") &&
              tasks.get(String(item["project"]))?.has(taskOf(item) ?? "")
            ),
        )
        .map(named);
      const added = (await Promise.all(projects.map(partWaits))).flat();
      return [...kept, ...(added as unknown as readonly Item[])];
    },
  };
}
