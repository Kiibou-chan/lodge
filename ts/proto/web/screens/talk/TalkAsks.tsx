import { isOpen } from "../../../shared/askedBook.ts";
import { talkOf } from "../../../shared/talk.ts";
import { TALK_NAMES, TALK_TASKS } from "../../../shared/talkCalls.ts";
import type { ChatEvent } from "../../api/chat.ts";
import { count, listed } from "../../parts/count.ts";

interface Props {
  readonly events: readonly ChatEvent[];
  readonly of: string;
  // The task whose result waits for the author's go.
  readonly level: string;
}
// What the talk before a task leaves to the author, said where the task's result waits for her
// go: how many questions it asks her and how many things it assumed for her, with the way there.
export function TalkAsks({ events, of, level }: Props) {
  const task = TALK_TASKS.find((each) => each === level);
  if (task === undefined) return null;
  const talk = talkOf(events, of, task);
  const asked = talk.asked.filter(isOpen).length;
  const assumed = talk.settled.filter((each) => each.assumption && each.assumes === null).length;
  if (asked === 0 && assumed === 0) return null;
  const holds = [
    ...(asked > 0 ? [`asks you ${count(asked, "question")}`] : []),
    ...(assumed > 0 ? [`assumes ${count(assumed, "thing")} for you`] : []),
  ];
  return (
    <p class="talk-asks">
      The talk before the {TALK_NAMES[task]} {listed(holds)}. Each thing that assumes an answer is
      marked there. <a href="#plan-talk">See the talk</a>
    </p>
  );
}
