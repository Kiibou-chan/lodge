// The seat's side of a plan's talks: once a turn of the plan's session has laid something out,
// the session in the author's seat answers it with a check beside, and the plan's session goes on.
import { isCall } from "../../shared/planCalls.ts";
import { planningOf, planOn } from "../../shared/plans.ts";
import { runOf } from "../../shared/run.ts";
import { seatOf, talkOf } from "../../shared/talk.ts";
import { TALK_TASKS, type TalkTask } from "../../shared/talkCalls.ts";
import type { ChatLog } from "../chats/log.ts";
import type { Seeder } from "../seed/agent.ts";
import { talkBrief } from "./brief.ts";
import type { TalkCheck } from "./check.ts";
import { rulesFor } from "./rules.ts";
import type { Seat } from "./seat.ts";

// Exchanges after which a talk waits for the author; the talk itself has no count.
const GUARD = 40;

const STOPPED = `This talk has gone through ${GUARD} exchanges and waits for you.\nWrite in the chat what should happen next.`;

interface Deps {
  readonly seeders: ReadonlyMap<string, Seeder>;
  readonly label: (project: string) => string | undefined;
  readonly seat?: Seat | undefined;
  readonly check?: TalkCheck | undefined;
  // Whether a turn of the plan's session runs in this chat, and the start of its next one.
  readonly busy: (log: ChatLog) => boolean;
  readonly start: (log: ChatLog) => void;
}

// The talk a plan's chat is in now: that of its next task, where that task is worked out.
export function talkNow(log: ChatLog): TalkTask | null {
  if (log.thread === null) return null;
  const run = runOf(planningOf(log.events), log.thread);
  const level = run?.next?.level;
  if (!run || run.paused || run.next?.state !== "doing") return null;
  return TALK_TASKS.find((task) => task === level) ?? null;
}

export function talkDesk(deps: Deps) {
  // The plans' chats whose seat answers now, each with when it started.
  const answering = new Map<string, string>();
  const says = (log: ChatLog, text: string) => log.put({ kind: "message", by: "session", text });

  // What the framing session settled and asked since the exchange before the open one.
  const turnOf = (log: ChatLog, of: string, task: TalkTask, from: string | null, said: string) => {
    const events = log.events;
    const start = from === null ? 0 : events.findIndex((event) => event.id === from) + 1;
    const own = events.slice(start).filter((event) => "of" in event && event.of === of);
    return {
      settled: own.flatMap((event) =>
        isCall(event, "talk-settle") && event.task === task
          ? [
              `- “${event.thing}” (${event.area}): ${event.text} Rests on: ${event.source}.${event.assumption ? " An assumption." : ""}${event.assumes ? ` Assumes the question ${event.assumes}.` : ""}`,
            ]
          : [],
      ),
      asked: own.flatMap((event) =>
        isCall(event, "talk-ask") && event.task === task
          ? [`- ${event.key}: “${event.text}” Until then: ${event.would}`]
          : [],
      ),
      said,
    };
  };

  return {
    // Since when the seat answers in a plan's chat, where it does.
    answering: (key: string) => answering.get(key),
    // Whether what a plan's chat asked last in its talk has no answer yet.
    waits(log: ChatLog): boolean {
      const task = talkNow(log);
      return (
        log.thread !== null && task !== null && talkOf(log.events, log.thread, task).open !== null
      );
    },
    // Has the seat answer what a plan's chat asked last, where nobody else does.
    async after(log: ChatLog): Promise<void> {
      const { seat } = deps;
      const seeder = deps.seeders.get(log.project);
      const of = log.thread;
      const task = talkNow(log);
      if (!seat || !seeder || of === null || task === null) return;
      if (answering.has(log.key) || deps.busy(log) || seatOf(log.events, of) === "author") return;
      const talk = talkOf(log.events, of, task);
      const open = talk.open;
      const plan = planOn(planningOf(log.events).plans, of);
      if (open === null || !plan) return;
      if (talk.exchanges.length > GUARD) {
        if (!log.events.some((event) => event.kind === "message" && event.text === STOPPED))
          says(log, STOPPED);
        return;
      }
      answering.set(log.key, new Date().toISOString());
      try {
        const [rules, brief] = await Promise.all([
          rulesFor(task),
          talkBrief(seeder, log, deps.label(log.project) ?? log.project, plan, task),
        ]);
        const before = talk.exchanges.at(-2)?.id ?? null;
        const [answer, findings] = await Promise.all([
          seat(log.key, rules, brief, open.say),
          deps.check?.(rules, brief, turnOf(log, of, task, before, open.say)) ?? [],
        ]);
        // The author answered meanwhile, or the talk went on without the seat.
        if (talkOf(log.events, of, task).open?.id !== open.id || deps.busy(log)) return;
        const own = { kind: "call", by: "session", of, task } as const;
        if (findings.length > 0) log.put({ ...own, tool: "talk-check", findings });
        log.put({ ...own, tool: "talk-answer", text: answer });
        answering.delete(log.key);
        deps.start(log);
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        if (talkOf(log.events, of, task).open?.id === open.id)
          says(
            log,
            `The session in your seat did not answer: ${why}\nAnswer in the chat yourself, or press “Answer yourself” and then “Let a session answer” to have it try again.`,
          );
      } finally {
        answering.delete(log.key);
      }
    },
  };
}
export type TalkDesk = ReturnType<typeof talkDesk>;
