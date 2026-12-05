// The rules of a plan's talks, from the text the author can read, cut to one task.
import type { TalkTask } from "../../shared/talkCalls.ts";

const RULES = new URL("../../TALK-RULES.md", import.meta.url);
const HEADS: Readonly<Record<TalkTask, string>> = {
  contract: "## Before the contract",
  plan: "## Before the steps",
  shape: "## Before the shape",
};

// The whole text, which the framing session reads after its instructions.
export const talkRules = () => Bun.file(RULES).text();

// The text for one talk: what holds for every talk, and the section of its task alone.
export async function rulesFor(task: TalkTask): Promise<string> {
  const sections = (await talkRules()).split(/^(?=## )/mu);
  const others = Object.values(HEADS).filter((head) => head !== HEADS[task]);
  return sections.filter((each) => !others.some((head) => each.startsWith(head))).join("");
}
