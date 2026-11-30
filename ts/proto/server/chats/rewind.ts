import type { ProjectRows } from "../rows.ts";
import type { ChatLog } from "./log.ts";

interface Deps {
  readonly rows: ProjectRows;
  // An operation as the person; null where the server refuses it.
  readonly person: (operation: string, body: Record<string, unknown>) => Promise<unknown>;
  readonly witness: (operation: string, body: Record<string, unknown>, result: unknown) => void;
}

// Takes a chat back to just before one of the person's messages or sets of answers: the project
// is as it was then, and the session's calls since are undone with it. What she did beside the
// chat since is hers, so it is done again where its record is still there. Answers with what she
// had written, for her to send again or change.
export async function rewind(log: ChatLog, to: string, deps: Deps) {
  const index = log.events.findIndex((event) => event.id === to);
  const target = log.events[index];
  const mark = log.marks.get(to);
  if (target === undefined || mark === undefined)
    throw new Error("The chat cannot go back to this point. Reload the page and try again.");
  await deps.rows.put(log.project, mark.rows);
  const undone = log.cut(index);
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
