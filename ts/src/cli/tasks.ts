import type { TaskListed, TaskShown } from "#app";
import type { Task } from "#core";
import type { Call } from "./client.ts";
import { readExact } from "./files.ts";
import type { TaskCommand } from "./grammar-tasks.ts";

function taskLine(task: Task): string {
  const step = task.step ? ` · step: ${task.step}` : "";
  const state =
    task.state === "done" && task.markedDone ? `done by ${task.markedDone.by}` : task.state;
  return `${task.id} · ${state} · ${task.kind} · ${task.assignee ?? "nobody"} · ${task.title}${step}`;
}
// Every mark names who made it and when, as the server recorded the actor.
function shownText({ task, children }: TaskShown): string {
  const lines = [taskLine(task), `created by ${task.by} at ${task.created}`];
  if (task.stepSet)
    lines.push(`step: ${task.step}, set by ${task.stepSet.by} at ${task.stepSet.at}`);
  if (task.builtFrom) lines.push(`built from ${task.builtFrom}`);
  if (task.markedDone) lines.push(`done by ${task.markedDone.by} at ${task.markedDone.at}`);
  const back = task.reopened;
  if (back) {
    const said = back.when === null ? back.where : `${back.where}, ${back.when}`;
    lines.push(`reopened by ${back.by} at ${back.at} (${said}):`);
    lines.push(
      ...back.reason
        .replace(/\n+$/u, "")
        .split("\n")
        .map((line) => `  ${line}`),
    );
  }
  const text = task.text.replace(/\n+$/u, "");
  if (text) lines.push("", text);
  if (children.length) lines.push("", "tasks:", ...children.map((t) => `  ${taskLine(t)}`));
  return lines.join("\n");
}
function listedText({ items }: TaskListed): string {
  if (!items.length) return "no tasks";
  return items
    .flatMap(({ task, children }) => [taskLine(task), ...children.map((t) => `  ${taskLine(t)}`)])
    .join("\n");
}
export async function runTask(
  command: TaskCommand,
  call: Call,
  out: (text: string) => void,
  local: (name: string) => string,
): Promise<number> {
  const print = (text: string) => out(`${text}\n`);
  const changed = async (operation: string, body: Readonly<Record<string, unknown>>) =>
    print(taskLine((await call(operation, body)) as Task));
  switch (command.verb) {
    case "new": {
      const text = command.file === null ? "" : readExact(local(command.file), "not UTF-8 text");
      const { title, taskKind: kind, parent, assignee, step, builtFrom } = command;
      const body = { title, text, kind, parent, assignee, step, builtFrom };
      print(`created ${taskLine((await call("task-new", body)) as Task)}`);
      break;
    }
    case "show":
      print(shownText((await call("task-show", { id: command.id })) as TaskShown));
      break;
    case "list":
      print(listedText((await call("task-list", {})) as TaskListed));
      break;
    case "assign":
      await changed("task-assign", { id: command.id, assignee: command.assignee });
      break;
    case "step":
      await changed("task-step", { id: command.id, step: command.step });
      break;
    case "built-from":
      await changed("task-built-from", { id: command.id, builtFrom: command.builtFrom });
      break;
    case "done":
      await changed("task-done", { id: command.id });
      break;
    case "reopen": {
      const reason = readExact(local(command.file), "not UTF-8 text");
      const { id, where, when } = command;
      await changed("task-reopen", { id, reason, where: where ?? "", when });
      break;
    }
  }
  return 0;
}
