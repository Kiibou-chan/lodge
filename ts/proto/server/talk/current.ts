import { planningOf } from "../../shared/plans.ts";
import { type RunTask, runOf } from "../../shared/run.ts";
import { TALK_TASKS } from "../../shared/talkCalls.ts";
import type { ChatLog } from "../chats/log.ts";

export function taskInTalk(task: RunTask | null) {
  return task?.state === "doing"
    ? (TALK_TASKS.find((level) => level === task.level) ?? null)
    : null;
}

export function talkNow(log: ChatLog) {
  if (log.thread === null) return null;
  return taskInTalk(runOf(planningOf(log.events), log.thread)?.next ?? null);
}
