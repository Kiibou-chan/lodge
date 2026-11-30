import type { Rule, RuleKind } from "./types.ts";

const GLOSS = "gloss, your rules for all papers";
const CHANGED = "gloss, changed to fit records and messages";
const AGENTS = "your instructions to agents";

function rule(
  id: string,
  kind: RuleKind,
  name: string,
  text: string,
  from: string,
  more: Partial<Pick<Rule, "avoid" | "prefer" | "applies">> = {},
): Rule {
  return {
    id,
    kind,
    name,
    rule: text,
    from,
    project: null,
    avoid: [],
    prefer: [],
    applies: null,
    ...more,
  };
}

// The rules the person starts with; the page adds, changes, and removes them.
export const STARTING_RULES: readonly Rule[] = [
  rule(
    "referent",
    "word",
    "Name the referent",
    'Name the thing meant, not a bare pronoun or a stand-in: "the move frees the shelf space", not "it frees it".',
    GLOSS,
  ),
  rule(
    "terms",
    "word",
    "Consistent terminology",
    "One term per thing and one sense per term: reuse the word the entries already use, not a synonym.",
    GLOSS,
  ),
  rule(
    "plain",
    "word",
    "Plain words, no metaphors",
    "State a claim literally, with a plain verb.\nA title says what the record holds, not a figure for it.",
    GLOSS,
    { avoid: ["frees up", "shifts over", "boils down to"], prefer: ["frees", "moves", "means"] },
  ),
  rule(
    "whose",
    "word",
    '"Whose" only after its noun',
    'Use "whose" only directly after the single noun it belongs to, and split the sentence otherwise.',
    GLOSS,
  ),
  rule(
    "house",
    "word",
    "House style",
    "British English, no em-dashes, and the Oxford comma.",
    GLOSS,
    { avoid: ["—", " -- "], prefer: ["a comma", "a new sentence"] },
  ),
  rule(
    "filler",
    "word",
    "No filler",
    "No opener, no closer, and no account of what the agent is about to do or has just done.",
    AGENTS,
    { avoid: ["Great", "Quick question", "Let me know", "I will now"], prefer: [] },
  ),
  rule(
    "content",
    "structure",
    "State the content where it is introduced",
    "No placeholder that a later sentence fills: say what the question or the case is in the sentence that brings it up.",
    GLOSS,
  ),
  rule(
    "semicolons",
    "structure",
    "Separate sentences over semicolons",
    "Two independent statements joined by a semicolon are written as two sentences.",
    GLOSS,
  ),
  rule("lines", "structure", "One sentence per line", "Each sentence is on its own line.", GLOSS),
  rule(
    "alone",
    "structure",
    "A record or message reads alone",
    'Nothing points outside the text: no "this", "the above", or "as discussed" whose referent the reader has not been given here.',
    CHANGED,
  ),
  rule(
    "length",
    "structure",
    "Sentences stay short",
    "No sentence is longer than 30 words.",
    CHANGED,
  ),
  rule(
    "holds",
    "structure",
    "An entry says what holds now",
    "An entry states what holds, and how it came about belongs in the decision.",
    CHANGED,
    { applies: "entries" },
  ),
  rule(
    "ids",
    "structure",
    "A record ID sits beside what it names",
    "A record ID follows directly after the thing it refers to, where it can be read as nothing else.",
    CHANGED,
  ),
  rule(
    "question",
    "structure",
    "The form of a question to you",
    "The question comes first, then the options, then a recommendation with its reason, and each message asks for one decision.",
    AGENTS,
    { applies: "questions to you" },
  ),
  rule(
    "terms-first",
    "argument",
    "Introduce a term before relying on it",
    "Say in plain words what a term is in the sentence that introduces it, or the one before.",
    GLOSS,
  ),
  rule(
    "absence",
    "argument",
    "Say why an absence matters",
    "A statement that something is missing says, in the same place, what follows from it.",
    GLOSS,
  ),
  rule(
    "reason",
    "argument",
    "Give the reason",
    "A decision's reasoning gives the reason for its statement, and a question says what its answer changes.",
    CHANGED,
  ),
  rule(
    "handle",
    "argument",
    "A claim carries a handle",
    "A claim about the code, the data, or a run names what it can be checked against: a file and line, a command, or a record.",
    CHANGED,
  ),
];
