// The check beside each answer of a plan's talk: it reads what the framing session's turn
// settled, asked, and said against the rules of the talk.
import { type Ask, findingsIn, JSON_ONLY, sentence } from "../chats/asking.ts";

// One turn of the framing session as the check reads it.
export interface TalkTurn {
  readonly settled: readonly string[];
  readonly asked: readonly string[];
  readonly said: string;
}
// What the check found, each as a sentence; empty where its answer could not be read.
export type TalkCheck = (
  rules: string,
  brief: string,
  turn: TalkTurn,
) => Promise<readonly string[]>;

const prompt = (rules: string, brief: string, { settled, asked, said }: TalkTurn) =>
  `You check one turn of a planning talk between two sessions against the rules of the talk.

${rules}

${brief}

Settled in this turn:
${settled.join("\n") || "(nothing)"}

Questions for the author added in this turn:
${asked.join("\n") || "(none)"}

What the framing session laid out and asked in this turn:
${said}

Report only what clearly breaks one of the rules 0, 3, 4, 4a, 5, 6, 7, 8, 9, 11, or 12; an answer in this talk counts as something a settled thing rests on.
${JSON_ONLY}: {"findings": [{"finding": "<one sentence that names the settled thing or the question in double quotes, the rule by its number, and what breaks it>"}]}
An empty list is a good answer. A finding is one plain sentence in British English.`;

export const talkCheck =
  (ask: Ask): TalkCheck =>
  async (rules, brief, turn) => {
    if (turn.settled.length === 0 && turn.asked.length === 0) return [];
    const found = await ask(prompt(rules, brief, turn))
      .then(findingsIn)
      .catch(() => null);
    return (found ?? []).map(sentence).filter((text) => text !== "");
  };
