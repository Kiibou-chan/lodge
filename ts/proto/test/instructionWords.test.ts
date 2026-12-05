import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The words `AGENT-TEXT.md` rules out of a text a model reads: the author is "they", never "she"
// or "her"; the author approves and never gives a "go"; a piece of a plan is a step, never a row.
const SERVER = join(import.meta.dir, "../server");
const FILES = [
  "chats/runNotes.ts",
  "chats/buildNotes.ts",
  "chats/held.ts",
  "chats/heldParts.ts",
  "chats/roundNotes.ts",
  "chats/judge.ts",
  "chats/planJudge.ts",
  "chats/buildCalls.ts",
  "chats/rounds.ts",
  "chats/turns.ts",
  "chats/planning.ts",
  "chats/contracts.ts",
  "chats/session.ts",
  "chats/planReview.ts",
  "chats/review.ts",
  "chats/checks.ts",
  "chats/place.ts",
  "chats/needs.ts",
  "chats/rowLines.ts",
  "chats/shapeSignature.ts",
  "chats/shapeTools.ts",
  "chats/termCalls.ts",
  "talk/ways.ts",
  "talk/buildAsk.ts",
  "settings/suggests.ts",
  "sessionTexts.ts",
  "chats/checkers.ts",
  "questions/notes.ts",
  "questions/calls.ts",
  "talk/notes.ts",
  "talk/brief.ts",
  "talk/seat.ts",
  "talk/check.ts",
  "talk/calls.ts",
  "builds/briefs.ts",
  "builds/refusals.ts",
  "builds/checks/judges.ts",
  "builds/checks/plain.ts",
  "builds/checks/planned.ts",
  "builds/checks/checkpoint.ts",
];
const BANNED = /\b(?:she|her|hers|go|gives? the go|goes on|go on|rows?)\b/iu;

// The text of every string and template literal of a source, with the code inside `${...}` left
// out of the text it sits in and read on its own.
function textsOf(source: string): string[] {
  const found: string[] = [];
  let at = 0;
  const skipComment = () => {
    const end = source.indexOf("\n", at);
    at = end === -1 ? source.length : end;
  };
  const code = (until: "}" | null): void => {
    let depth = 0;
    while (at < source.length) {
      const here = source[at] as string;
      if (here === "/" && source[at + 1] === "/") {
        skipComment();
      } else if (here === '"' || here === "'") {
        const end = here;
        let text = "";
        at++;
        while (at < source.length && source[at] !== end) {
          if (source[at] === "\\") at++;
          text += source[at];
          at++;
        }
        at++;
        found.push(text);
      } else if (here === "`") {
        at++;
        let text = "";
        while (at < source.length && source[at] !== "`") {
          if (source[at] === "\\") {
            at += 2;
          } else if (source[at] === "$" && source[at + 1] === "{") {
            at += 2;
            code("}");
          } else {
            text += source[at];
            at++;
          }
        }
        at++;
        found.push(text);
      } else if (here === "{") {
        depth++;
        at++;
      } else if (here === "}") {
        if (until === "}" && depth === 0) {
          at++;
          return;
        }
        depth--;
        at++;
      } else {
        at++;
      }
    }
  };
  code(null);
  return found;
}

test("a text a model reads names the author 'they' and a piece of a plan a step", () => {
  const found: string[] = [];
  for (const file of FILES)
    for (const text of textsOf(readFileSync(join(SERVER, file), "utf8"))) {
      if (!text.includes(" ")) continue;
      const word = BANNED.exec(text)?.[0];
      if (word !== undefined) found.push(`${file}: ${word}: ${text.slice(0, 70)}`);
    }
  expect(found).toEqual([]);
});

// No judge has read these three: the record checks' prompts, the session texts, and the type words
// of the shape tool, whose sentences are lists. Their sentences stay as they were.
const NOT_JUDGED_FOR_LENGTH = ["sessionTexts.ts", "chats/checkers.ts", "chats/shapeTools.ts"];

test("a sentence of a text a model reads has at most 25 words", () => {
  const long: string[] = [];
  for (const file of FILES.filter((each) => !NOT_JUDGED_FOR_LENGTH.includes(each)))
    for (const text of textsOf(readFileSync(join(SERVER, file), "utf8")))
      for (const sentence of text.split(/(?<=[.;:?])\s+|\n/u)) {
        const words = sentence.trim().split(/\s+/u).length;
        if (text.includes(" ") && words > 25)
          long.push(`${file}: ${words}: ${sentence.slice(0, 70)}`);
      }
  expect(long).toEqual([]);
});
