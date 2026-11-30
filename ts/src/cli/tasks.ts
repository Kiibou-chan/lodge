import type { TaskListed, TaskShown } from "#app";
import { oneLine, suppliedLines, type Task } from "#core";
import type { Call } from "./client.ts";
import { readExact } from "./files.ts";
import type { TaskCommand } from "./grammar-tasks.ts";
import { showSteps } from "./task-show-steps.ts";
import { runCheck } from "./task-verbs-check.ts";
import { runMove } from "./task-verbs-moves.ts";
import { runUsage } from "./task-verbs-usage.ts";

function taskLine(task: Task): string {
  const step = task.step ? ` · step: ${oneLine(task.step)}` : "";
  const state =
    task.state === "done" && task.markedDone
      ? `done by ${oneLine(task.markedDone.by)}`
      : task.state;
  return `${task.id} · ${state} · ${task.kind} · ${oneLine(task.assignee ?? "nobody")} · ${oneLine(task.title)}${step}`;
}
// Each supplied line indented, so none can pass for one of the lines lodge writes.
function indented(text: string): string[] {
  return suppliedLines(text).map((line) => (line ? `  ${line}` : ""));
}
// Every mark names who made it and when, as the server recorded the actor.
function shownText({ task, children }: TaskShown): string {
  const lines = [taskLine(task), `created by ${oneLine(task.by)} at ${task.created}`];
  if (task.stepSet)
    lines.push(
      `step: ${oneLine(task.step)}, set by ${oneLine(task.stepSet.by)} at ${task.stepSet.at}`,
    );
  if (task.builtFrom) lines.push(`built from ${oneLine(task.builtFrom)}`);
  if (task.markedDone)
    lines.push(`done by ${oneLine(task.markedDone.by)} at ${task.markedDone.at}`);
  const back = task.reopened;
  if (back) {
    const said = oneLine(back.when === null ? back.where : `${back.where}, ${back.when}`);
    lines.push(
      `reopened by ${oneLine(back.by)} at ${back.at} (${said}):`,
      ...indented(back.reason),
    );
  }
  const text = indented(task.text);
  if (text.length) lines.push("", ...text);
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
    case "check":
      return runCheck(command, call, out);
    case "go":
    case "back":
      return runMove(command, call, out);
    case "usage":
    case "flags":
      return runUsage(command, call, out);
    case "new": {
      const text = command.file === null ? "" : readExact(local(command.file), "not UTF-8 text");
      const { title, taskKind: kind, parent, assignee, step, builtFrom } = command;
      const body = { title, text, kind, parent, assignee, step, builtFrom };
      print(`created ${taskLine((await call("task-new", body)) as Task)}`);
      break;
    }
    case "show":
      print(shownText((await call("task-show", { id: command.id })) as TaskShown));
      await showSteps(call, command.id, out);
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
