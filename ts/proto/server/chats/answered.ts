import type { ChatEvent } from "./types.ts";

// What lodge keeps as her confirming words where she confirmed by answering and typed nothing.
const BY_ANSWER = "Confirmed by answering in the project chat.";

// What a record from an answer of hers rests on, as lodge keeps it. Only what she typed is kept
// as her words: an offered choice is the session's wording, so that she took it is said in the
// session's account.
export interface Rests {
  readonly typed?: string;
  readonly account?: string;
  // The words her confirmation carries.
  readonly words: string;
}

// `quote` is her words as the session copied them, and `settles` the open points the record
// answers. A record that answers no point rests on a message, which she typed.
export function restsOn(
  events: readonly ChatEvent[],
  settles: readonly string[],
  quote: string,
): Rests {
  const answers = new Map<string, string>();
  for (const event of events)
    if (event.kind === "call" && event.tool === "respond")
      for (const answer of event.answers) answers.set(answer.point, answer.text);
  const asked = events.flatMap((event) =>
    event.kind === "call" && event.tool === "open-point" && settles.includes(event.id)
      ? [{ text: event.text, choices: event.choices ?? [], answer: answers.get(event.id) }]
      : [],
  );
  const answered = asked.flatMap(({ text, choices, answer }) => {
    if (answer === undefined) return [];
    const lines = answer.split("\n").filter((line) => line.trim() !== "");
    const picks = lines.filter((line) => choices.includes(line));
    return [{ text, picks, own: lines.filter((line) => !picks.includes(line)) }];
  });
  if (answered.length === 0) return { typed: quote, words: quote };
  const typed = answered.flatMap((each) => each.own).join("\n");
  const account = answered
    .filter((each) => each.picks.length > 0)
    .map(
      ({ text, picks }) =>
        `Asked “${text}”, the author took the offered ${picks.length === 1 ? "choice" : "choices"} ${picks.map((pick) => `“${pick}”`).join(", ")}.`,
    )
    .join(" ");
  return {
    ...(typed !== "" ? { typed } : {}),
    ...(account !== "" ? { account } : {}),
    words: typed !== "" ? typed : BY_ANSWER,
  };
}

// The words a confirmation carries for a record that folds earlier ones into one: what she typed
// for those, or that she answered.
export const wordsOf = (typed: readonly string[]) =>
  typed.length > 0 ? typed.join("\n") : BY_ANSWER;
