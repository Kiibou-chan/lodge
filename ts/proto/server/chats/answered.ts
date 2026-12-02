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

interface Answered {
  readonly point: string;
  readonly text: string;
  readonly picks: readonly string[];
  readonly own: readonly string[];
}

const linesOf = (text: string) => text.split("\n").filter((line) => line.trim() !== "");
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Every open point she answered, with the offered choices she took and what she typed herself.
function answeredIn(events: readonly ChatEvent[]): readonly Answered[] {
  const answers = new Map<string, string>();
  for (const event of events)
    if (event.kind === "call" && event.tool === "respond")
      for (const answer of event.answers) answers.set(answer.point, answer.text);
  return events.flatMap((event) => {
    if (event.kind !== "call" || event.tool !== "open-point") return [];
    const answer = answers.get(event.id);
    if (answer === undefined) return [];
    const lines = linesOf(answer);
    const picks = lines.filter((line) => (event.choices ?? []).includes(line));
    return [
      {
        point: event.id,
        text: event.text,
        picks,
        own: lines.filter((line) => !picks.includes(line)),
      },
    ];
  });
}

// `quote` is her words as the session copied them, and `settles` the open points the record
// answers. A record that names no point can still copy a choice she took, when it rewrites a
// record that answered one: such a line counts as the choice, not as typed. Any other record
// that answers no point rests on a message, which she typed.
export function restsOn(
  events: readonly ChatEvent[],
  settles: readonly string[],
  quote: string,
): Rests {
  const all = answeredIn(events);
  const named = all.filter((each) => settles.includes(each.point));
  const copied = (line: string) => (each: Answered) => each.picks.some((pick) => same(pick, line));
  const answered =
    named.length > 0
      ? named
      : all.filter((each) => linesOf(quote).some((line) => copied(line)(each)));
  if (answered.length === 0) return { typed: quote, words: quote };
  const typed = (
    named.length > 0
      ? answered.flatMap((each) => each.own)
      : linesOf(quote).filter((line) => !answered.some(copied(line)))
  ).join("\n");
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
