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

// What a read of a whole talk finds that it did not ask, as it is about to end; empty where
// nothing is missing or the answer could not be read.
export type TalkMissed = (rules: string, brief: string, task: string) => Promise<readonly string[]>;

const missedPrompt = (rules: string, brief: string, task: string) =>
  `You read a planning talk between two sessions that is about to end.

${rules}

${brief}

The talk before the ${task} says it has nothing left to ask. What it settled, asks the author, and set aside stands under "What its talks have left so far".
Name each matter of this talk's task under rule 0 that the talk neither settled, nor asked of the author, nor set aside:
A: something another part of the roadmap needs of this part according to that part's records, which nothing here covers;
B: something a record of this part says that nothing here covers;
C: a settled thing that allows less than a record or a line of the contract promises and is not a question for the author (rule 4a);
D: something a builder or the next task would have to guess, and that changes this talk's result.
Matters that belong to a later task are no finding.
${JSON_ONLY}: {"findings": [{"finding": "<one sentence that names the matter and the record or part it comes from>"}]}
An empty list is a good answer. Report only what you are sure of, at most eight findings, the weightiest first.
A finding is one plain sentence in British English.`;

export const talkMissed =
  (ask: Ask): TalkMissed =>
  async (rules, brief, task) => {
    const found = await ask(missedPrompt(rules, brief, task))
      .then(findingsIn)
      .catch(() => null);
    return (found ?? []).map(sentence).filter((text) => text !== "");
  };
