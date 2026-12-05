import type { Talk } from "../../../shared/talk.ts";
import type { LaterTask, TalkTask } from "../../../shared/talkCalls.ts";

export const TASK_WORDS: Readonly<Record<TalkTask, string>> = {
  contract: "Before the contract",
  plan: "Before the steps",
  shape: "Before the shape of the code",
};
export const LATER_WORDS: Readonly<Record<LaterTask, string>> = {
  plan: "For the steps",
  shape: "For the shape of the code",
  build: "For the build",
};

// How far a talk is, as a chip: its words and its tone.
export function standsOf(
  talk: Talk,
  seat: "agent" | "author",
  working: boolean,
): { readonly text: string; readonly tone?: string } {
  if (talk.done) return { text: "Done" };
  if (!talk.started) return { text: "Not started" };
  if (talk.open !== null)
    return seat === "author"
      ? { text: "Waits for your answer", tone: "question" }
      : { text: "The session in your seat answers", tone: "go" };
  return working
    ? { text: "The planning session lays out the next thing", tone: "go" }
    : { text: "Paused" };
}
