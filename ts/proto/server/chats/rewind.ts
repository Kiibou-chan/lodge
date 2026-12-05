import { plansOf } from "../../shared/plans.ts";
import type { ProjectRows, Rows } from "../rows.ts";
import type { ChatLog } from "./log.ts";
import type { ChatEvent, Fresh } from "./types.ts";

interface Deps {
  readonly rows: ProjectRows;
  // An operation as the person; null where the server refuses it.
  readonly person: (operation: string, body: Record<string, unknown>) => Promise<unknown>;
  readonly witness: (operation: string, body: Record<string, unknown>, result: unknown) => void;
}

type Built = Extract<
  ChatEvent,
  { tool: "build" | "built" | "build-back" | "build-stop" | "step-ok" }
>;
const BUILDING: readonly string[] = ["build", "built", "build-back", "build-stop", "step-ok"];
// What builders did, and what the person told them, from `index` on, for the steps that had her
// go before it: a rewind of the chat does not take the building back, whose files stay.
function buildingSince(log: ChatLog, index: number): readonly Built[] {
  const going = new Set(
    plansOf(log.events.slice(0, index)).flatMap((plan) =>
      plan.steps.filter((step) => step.state !== "draft").map((step) => step.id),
    ),
  );
  return log.events
    .slice(index)
    .filter(
      (event): event is Built =>
        event.kind === "call" && BUILDING.includes(event.tool) && going.has((event as Built).step),
    );
}

function linksInRows(log: ChatLog, rows: Rows) {
  const ids = new Set(rows["tasks"]?.map((row) => row["id"]));
  return Object.fromEntries(
    Object.entries(log.taskLinks()).flatMap(([proposal, tasks]) => {
      const kept = Object.entries(tasks).filter(([, task]) => ids.has(task));
      return kept.length === 0 ? [] : [[proposal, Object.fromEntries(kept)]];
    }),
  );
}

// Takes a chat back to just before one of the person's messages or sets of answers: the project
// is as it was then, and the session's calls since are undone with it. What she did beside the
// chat since is hers, so it is done again where its record is still there. What builders did since
// stays in the list, for the steps that had her go before. Answers with what she
// had written, for her to send again or change.
export async function rewind(log: ChatLog, to: string, deps: Deps) {
  const index = log.events.findIndex((event) => event.id === to);
  const target = log.events[index];
  const mark = log.marks.get(to);
  if (target === undefined || mark === undefined)
    throw new Error("The chat cannot go back to this point. Reload the page and try again.");
  await deps.rows.put(log.project, mark.rows);
  const building = buildingSince(log, index);
  const undone = log.cut(index);
  const links = mark.approvalTasks ?? linksInRows(log, mark.rows);
  log.approvalTasks.clear();
  for (const [proposal, tasks] of Object.entries(links))
    log.approvalTasks.set(proposal, { ...tasks });
  for (const { id: _id, at, ...event } of building) {
    log.backdate(at);
    log.put(event as Fresh);
  }
  log.backdate(null);
  // A thread she opened in the undone stretch gets a new ID when it is opened again.
  const reopened = new Map<string, string>();
  for (const act of undone) {
    const thread = reopened.get(act.body["thread"] as string);
    // The project may have been renamed since she did it.
    const body = { ...act.body, project: log.project, ...(thread === undefined ? {} : { thread }) };
    const result = await deps.person(act.operation, body);
    if (result === null) continue;
    const before = log.events.length;
    deps.witness(act.operation, body, result);
    const again = log.events[before];
    if (act.noted.kind === "call" && act.noted.tool === "ask")
      if (again?.kind === "call" && again.tool === "ask")
        reopened.set(act.noted.thread, again.thread);
  }
  return {
    text: target.kind === "message" ? target.text : "",
    answers: target.kind === "call" && target.tool === "respond" ? target.answers : [],
  };
}
