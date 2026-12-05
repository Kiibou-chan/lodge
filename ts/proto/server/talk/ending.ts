// The read of a plan's talk as its session says it is done: what it did not ask sends the session
// back to the talk, twice at most for one talk.
import { planningOf, planOn } from "../../shared/plans.ts";
import { talkOf } from "../../shared/talk.ts";
import { TALK_NAMES, TALK_TASKS } from "../../shared/talkCalls.ts";
import type { ChatLog } from "../chats/log.ts";
import type { Seeder } from "../seed/agent.ts";
import { talkBrief } from "./brief.ts";
import type { TalkMissed } from "./check.ts";
import { rulesFor } from "./rules.ts";

const SENT_BACK = 2;
type Body = Readonly<Record<string, unknown>>;

// Why a talk-done is not taken yet for what the talk did not ask; null where it is taken, or
// refused anyway.
export const talkEnding =
  (missed: TalkMissed | undefined, label: (project: string) => string | undefined) =>
  async (log: ChatLog, seeder: Seeder, body: Body): Promise<string | null> => {
    const task = TALK_TASKS.find((each) => each === body["task"]);
    const plan = planOn(planningOf(log.events).plans, String(body["of"]));
    if (!missed || !plan || task === undefined) return null;
    const talk = talkOf(log.events, plan.of, task);
    const left = Array.isArray(body["left"]) ? body["left"].length : 0;
    if (talk.missed.length >= SENT_BACK || left < talk.toAsk.length) return null;
    const findings = await missed(
      await rulesFor(task),
      await talkBrief(seeder, log, label(log.project) ?? log.project, plan, task),
      TALK_NAMES[task],
    );
    if (findings.length === 0) return null;
    log.put({ kind: "call", by: "session", tool: "talk-missed", of: plan.of, task, findings });
    return [
      "Not done yet. A read of the talk against the records and the other parts found matters it did not ask:",
      ...findings.map((each) => `- ${each}`),
      "Take each up in one of four ways.",
      "- State it with talk-say.",
      "- Settle it with what it rests on.",
      "- Ask the author.",
      "- Set it aside with talk-later, where it belongs to a later task.",
      "Where a finding is wrong, say why in your next talk-say. Then send talk-done again.",
    ].join("\n");
  };
