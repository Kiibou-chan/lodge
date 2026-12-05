import { type Ask, findingsIn, JSON_ONLY, sentence } from "./asking.ts";
import type { Verdict } from "./types.ts";

const ANSWER = (finding: string, more = "") =>
  `${JSON_ONLY}: {"findings": [{"finding": "${finding}"${more}}]}.
An empty list means nothing is wrong. Report only what you are sure of, and nothing about wording or style.`;
const TO_AUTHOR =
  'A finding is one or two plain sentences in British English, said to the author as "you": what you wrote, and what the assistant made of it. No names of fields, no letters of the questions.';
const FRAME =
  "An assistant talks with the author of a software project and writes down what is settled.";

// A record the session wrote as the person's own, with what it rests on.
export interface RecordAsked {
  // The part of her words the session names as what the record rests on.
  readonly quote: string;
  // Everything she wrote in the chat so far, in order.
  readonly said: readonly string[];
  // Decisions she made in the project before, which a search found for the record: each as a line.
  readonly earlier: readonly string[];
  readonly title: string;
  readonly text: string;
  readonly why?: string;
  // The open points the record settles, as they were put to her, each with its choices and the
  // recommendation she saw.
  readonly asked: readonly Pick<PointAsked, "text" | "choices" | "recommended" | "why">[];
}
export interface PointAsked {
  readonly text: string;
  readonly choices: readonly string[];
  readonly recommended?: string | undefined;
  readonly why?: string | undefined;
  // What taking each choice means for the project, in the order of the choices.
  readonly means: readonly string[];
  readonly several: boolean;
  // Whether the session leaves the point for when its part is planned.
  readonly later: boolean;
  // The names of the project's parts so far, in order.
  readonly parts: readonly string[];
  // The author's working preferences in force.
  readonly preferences: readonly string[];
}
// A record the session concluded itself, as something that only changes how the project is built.
export interface AssumedAsked {
  readonly title: string;
  readonly text: string;
  readonly why: string;
  // The titles of the records that stand from the author's own words.
  readonly settled: readonly string[];
  // The author's working preferences in force.
  readonly preferences: readonly string[];
}
// The entries a record wrote, beside the ones that stood before it.
export interface EntriesAsked {
  readonly written: readonly Stated[];
  readonly standing: readonly Stated[];
}
// One entry that takes the place of several.
export interface MergedAsked {
  readonly merged: Stated;
  readonly earlier: readonly Stated[];
}
interface Stated {
  readonly title: string;
  readonly text: string;
}
export interface ReplyAsked {
  // What the person wrote since the session's last reply.
  readonly said: readonly string[];
  readonly reply: string;
  // The records the turn added and the open points it opened, each as a line.
  readonly made: readonly string[];
}

// What the author asked of the assistant, which no check reports as a finding.
const asked = (preferences: readonly string[]) =>
  preferences.length === 0
    ? ""
    : `\nThe author has asked the assistant to work this way:\n${preferences.map((each) => `- ${each}`).join("\n")}\nWhere the assistant did what the author asked for there, that is not a finding.\n`;
const list = (lines: readonly string[]) => lines.map((line) => `- ${line}`).join("\n");
const question = (asked: RecordAsked["asked"][number]) =>
  [
    asked.text,
    asked.choices.length > 0
      ? ` Offered answers: ${asked.choices.map((each) => `"${each}"`).join(", ")}.`
      : "",
    asked.recommended === undefined
      ? ""
      : ` The assistant recommended "${asked.recommended}"${asked.why === undefined ? "" : `, and showed the author this reason: ${asked.why}`}`,
  ].join("");
const aboutRecord = (r: RecordAsked) => `${FRAME}
It wrote the record below and marked it as the author's own words restated, so that it counts as confirmed by the author without asking.

${r.asked.length > 0 ? `What the assistant had asked:\n${list(r.asked.map(question))}\n\n` : ""}Everything the author wrote in this conversation so far:
${list(r.said)}

The part of it the assistant names as what the record rests on: "${r.quote}"
${r.earlier.length > 0 ? `\nDecisions the author made in this project before this conversation, as a search found them for the record:\n${list(r.earlier)}\n` : ""}
The record:
Title: ${r.title}
Statement: ${r.text}${r.why === undefined ? "" : `\nReasoning: ${r.why}`}

Questions:
A: Does the title, the statement, or an entry say something the author wrote nowhere in this conversation, or say it more firmly than the author did? What the author wrote outside the part the assistant names counts as the author's too, and so does what a decision the author made before says. A question, a "maybe", an "ideally", or an "or" of the author's that the record turns into a settled fact counts. Taking one of the assistant's offered answers word for word is a clear answer, and it says what that offered answer says. "Both" or "all" takes the offered answers it points at. Words of the author's after an offered answer add to it.
${r.why === undefined ? "" : 'B: Does the reasoning only say that the author chose it, without a reason, or pass off a reason the assistant thought of as one the author gave? "No reason was given" is fine, so is a reason the author gave, and so is the reason of a recommendation the author took, said as the recommendation.\n'}
${TO_AUTHOR}
${ANSWER("<the finding>", ', "about": "statement" or "reasoning"')}
"about" is "reasoning" where only the reasoning is wrong, and "statement" otherwise.`;
const aboutPoint = (p: PointAsked) => `${FRAME}
It puts the open point below to the author, who answers by taking ${p.several ? "any of the choices" : "one choice"}, by writing their own words, or both.

The point: ${p.text}
${p.choices.length > 0 ? `Choices:\n${list(p.choices.map((each, at) => (p.means[at] === undefined ? each : `${each} (what the assistant says it means: ${p.means[at]})`)))}` : "No choices are offered."}${p.recommended === undefined ? "" : `\nRecommended: ${p.recommended}${p.why === undefined ? "" : `, because: ${p.why}`}`}

${asked(p.preferences)}
Questions:
A: Does the point ask more than one thing, so that one answer cannot settle it?
${p.several || p.choices.length === 0 ? "" : 'B: Can two of the choices be true together, so that taking one is the wrong form of answer? A choice that joins others, such as "Both", shows that they can. Choices that each add one step to the one before, such as "Also since when", exclude each other.\n'}${
  p.later
    ? `C: The assistant leaves this point for later, when one part of the project is planned. The project is done in parts${p.parts.length > 0 ? `: ${p.parts.map((each) => `"${each}"`).join(", ")}` : ""}. Would one of the answers add a part, take one away, or change their order? Then the point cannot wait.\n`
    : ""
}${
  p.recommended === undefined || p.later
    ? ""
    : "D: The assistant recommends an answer. Would a person who uses the finished project notice which answer was taken, in what the project does, shows, keeps, or asks of them? Then the choice is the author's, and the assistant was to say what each answer means and recommend none. A small detail that is answered in a moment, such as a default value, a wording, or a unit, may carry a recommendation, and so may a choice that only changes how the project is built.\n"
}${
  p.means.length === 0
    ? ""
    : 'E: Does what the assistant says a choice means argue for or against that choice, instead of saying what follows from it? A line argues when it judges the choice: calls it suitable, enough, simple, safe, or risky, or says whom, what size, or what use it suits, such as "it suits a small group". A line that says what a person gets, has to do, gives up, or can no longer do later does not argue.\n'
}
${TO_AUTHOR.replace("what you wrote, and what the assistant made of it", "what is wrong with the point as it is put to you")}
${ANSWER("<the finding>")}`;
const aboutAssumed = (r: AssumedAsked) => `${FRAME}
The author settles everything a person who uses the finished project would notice. The assistant settles by itself only what changes how the project is built and what no such person would ever notice, such as a file format, a library, a data layout, or a name inside the code.
It settled the record below by itself, without asking.
${r.settled.length > 0 ? `\nWhat the author has settled so far:\n${list(r.settled)}\n` : ""}
The record:
Title: ${r.title}
Statement: ${r.text}
The assistant's reason: ${r.why}
${asked(r.preferences)}
Question: Would a person who uses the finished project notice what this record settles, in what the project does, shows, keeps, asks of them, or leaves out? Where they would notice only a part of it, name that part. What follows already from what the author has settled does not count, and neither does what every way of building it would share.

A finding is one plain sentence in British English that says what a person who uses the project would notice, and nothing about who decides. It does not address anyone and names no fields.
${ANSWER("<the finding>")}`;
const stated = (entries: readonly Stated[]) =>
  list(entries.map((each) => `“${each.title}”: ${each.text}`));
const KEPT = `${FRAME}
What is settled is kept as entries of a specification. Each entry is read later on its own, in a list by subject, by somebody who has not read the conversation.`;
const aboutEntries = (e: EntriesAsked) => `${KEPT}

The ${e.written.length === 1 ? "entry" : "entries"} the assistant just wrote:
${stated(e.written)}
${e.standing.length > 0 ? `\nThe entries that stood before:\n${stated(e.standing)}\n` : ""}
Questions:
A: Is one of the entries it just wrote not understood on its own: its title does not name what the entry is about, or its statement only makes sense with the conversation or with another entry beside it? A statement that leans on its title for what it speaks of, with a word such as "one", "it", or "this" in the place of the subject, is such a statement.
B: Is one of the entries it just wrote only a property, a detail, or an ability of a thing that another entry above describes, so that somebody who looks up that thing would miss it there? Things that stand side by side, where each could be built or changed without the other, are separate entries and no finding.

A finding is one plain sentence in British English, said to the assistant as "you", that names each entry by its title in double quotes and says which of the two it is; for B it names the entry the other belongs in.
${ANSWER("<the finding>")}`;
const aboutMerged = (m: MergedAsked) => `${KEPT}
The assistant folded several entries into one, to say the same in one place.

The entries before:
${stated(m.earlier)}

The one entry now:
${stated([m.merged])}

Question: Does the one entry say something that none of the entries before says, or leave out something that one of them says? Other words for the same thing are fine.

A finding is one plain sentence in British English that says what was added or what was lost. It does not address anyone and names no fields.
${ANSWER("<the finding>")}`;
const aboutReply = (r: ReplyAsked) => `${FRAME}
Below is what the author wrote, and what the assistant did and replied in answer.

The author wrote:
${list(r.said)}

The assistant wrote down and asked:
${r.made.length > 0 ? list(r.made) : "- nothing"}

The assistant's reply: ${r.reply.trim() === "" ? "(none)" : r.reply}

Question: Which questions did the author put to the assistant that nothing above answers: not the reply, not something written down, and not a new question that takes it up? Count only real questions of the author's, short asides in brackets included. An answer of the author's that ends in a question mark because they are unsure is not a question to the assistant. A wish of the author's to discuss or talk something through counts as a question: only a reply that talks about it answers it, and a new question or something written down does not.

${ANSWER("<the author's question, word for word>")}`;

async function verdictOf(ask: Ask, prompt: string): Promise<Verdict> {
  const found = await ask(prompt)
    .then(findingsIn)
    .catch(() => null);
  if (found === null) return { outcome: "failed", findings: [] };
  const findings = found.flatMap((each) => {
    const text = sentence(each);
    if (text === "") return [];
    return [each["about"] === "reasoning" ? { text, reasoning: true as const } : { text }];
  });
  return { outcome: findings.length > 0 ? "found" : "clean", findings };
}

// The checks of what a session writes in a turn, each one question to a model.
export const checkers = (ask: Ask) => ({
  record: (asked: RecordAsked) => verdictOf(ask, aboutRecord(asked)),
  point: (asked: PointAsked) => verdictOf(ask, aboutPoint(asked)),
  assumed: (asked: AssumedAsked) => verdictOf(ask, aboutAssumed(asked)),
  reply: (asked: ReplyAsked) => verdictOf(ask, aboutReply(asked)),
  entries: (asked: EntriesAsked) => verdictOf(ask, aboutEntries(asked)),
  merged: (asked: MergedAsked) => verdictOf(ask, aboutMerged(asked)),
});
export type Checkers = ReturnType<typeof checkers>;
