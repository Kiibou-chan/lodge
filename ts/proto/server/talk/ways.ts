// The ways of a question to the author, as `talk-ask` takes them.
import { type TalkWay, WAYS_MAX, WAYS_MIN } from "../../shared/talkCalls.ts";

type Body = Readonly<Record<string, unknown>>;

const trimmed = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function wayIn(value: unknown): TalkWay {
  const each = (value ?? {}) as Body;
  const text = trimmed(each["text"]);
  const means = trimmed(each["means"]);
  if (text === "" || means === "")
    throw new Error('each way of "talk-ask" has "text", the answer, and "means", one sentence');
  return { text, means };
}

// The ways of a question, with the index of the one assumed, and the text of that one as the
// question's "would"; none where the question gives no ways.
export function waysIn(body: Body): {
  readonly ways: readonly TalkWay[];
  readonly assumed: number;
  readonly would: string;
} | null {
  const {
    ways: given,
    assumed,
    would,
  } = body as { ways?: unknown; assumed?: unknown; would?: unknown };
  if (given === undefined) {
    if (assumed !== undefined)
      throw new Error(
        '"assumed" names one of the "ways"; this call gives none: give "ways", or leave out "assumed"',
      );
    return null;
  }
  if (!Array.isArray(given) || given.length < WAYS_MIN || given.length > WAYS_MAX)
    throw new Error(
      `"ways" is a list of ${WAYS_MIN} to ${WAYS_MAX} ways, each with "text" and "means"`,
    );
  const ways = given.map(wayIn);
  if (new Set(ways.map((way) => way.text)).size !== ways.length)
    throw new Error('give each way of "talk-ask" its own "text"');
  if (
    typeof assumed !== "number" ||
    !Number.isInteger(assumed) ||
    assumed < 0 ||
    assumed >= ways.length
  )
    throw new Error(
      '"assumed" is the index, from 0, of the way that holds until the author answers',
    );
  const text = ways[assumed]?.text ?? "";
  if (trimmed(would) !== "" && trimmed(would) !== text)
    throw new Error('"would" is the text of the assumed way: leave it out, or give that text');
  return { ways, assumed, would: text };
}
