// The calls that record a term in a project's chat: the session's `term`, and what the person
// does to a term on the Records screen.
import { visible } from "../../shared/takeback.ts";
import { termsOf } from "../../shared/terms.ts";
import type { ChatLog } from "./log.ts";

type Body = Readonly<Record<string, unknown>>;

const textOf = (body: Body, name: string) => {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`term needs "${name}" as text`);
  return value.trim();
};
const sourcesOf = (body: Body) => {
  const value = body["from"] ?? [];
  if (!Array.isArray(value) || value.some((each) => typeof each !== "string"))
    throw new Error('term takes "from" as a list of texts');
  return value as string[];
};
// The IDs of what a term can come from: the entries of the chat that stand, its records, and
// their entries.
function sourceIds(log: ChatLog): ReadonlySet<string> {
  const events = visible(log.events);
  const ids = new Set(events.map((event) => event.id));
  for (const event of events) {
    if (event.kind !== "call" || event.tool !== "add") continue;
    ids.add(event.record);
    ids.add(event.entry);
    for (const each of event.entries ?? []) ids.add(each.id);
  }
  ids.delete("");
  return ids;
}
// A word as two words are compared: in lower case, with one space between words and without a
// plural "s".
const sameAs = (word: string) => word.trim().toLowerCase().replace(/\s+/gu, " ").replace(/s$/u, "");
const wordOf = (body: Body) => {
  const word = textOf(body, "word");
  if (word.length < 2) throw new Error('term needs "word" with two characters or more');
  if (!/\p{L}/u.test(word)) throw new Error('term needs "word" with at least one letter');
  return word;
};

// Records a term for the session, or refuses it. Answers undefined for any other tool.
export function termCall(log: ChatLog, body: Body): unknown {
  if (body["tool"] !== "term") return undefined;
  const word = wordOf(body);
  const means = textOf(body, "means");
  const from = sourcesOf(body);
  const area = body["area"] == null ? undefined : textOf(body, "area");
  const replaces = body["replaces"] == null ? undefined : textOf(body, "replaces");
  const known = sourceIds(log);
  const apart = from.find((id) => !known.has(id));
  if (apart !== undefined)
    throw new Error(
      `"from" names no record or entry ${apart} in this chat: give the IDs of records or entries of this chat`,
    );
  const current = termsOf(log.events);
  if (replaces !== undefined && !current.some((each) => each.id === replaces))
    throw new Error(
      `no current term ${replaces} in this chat: read the terms again with chat-terms`,
    );
  const same = current.find((each) => sameAs(each.word) === sameAs(word) && each.id !== replaces);
  if (same)
    throw new Error(
      `${same.id} is the term “${same.word}” already: give "replaces": "${same.id}" to correct its meaning`,
    );
  const made = log.put({
    kind: "call",
    by: "session",
    tool: "term",
    word,
    means,
    from,
    ...(area !== undefined ? { area } : {}),
    ...(replaces !== undefined ? { replaces } : {}),
  });
  return { id: made.id };
}

// What the person does to a term: changes its meaning, or confirms it as it stands. Answers
// undefined for any other operation.
export function termAct(log: ChatLog, operation: string, body: Body): Promise<unknown> | undefined {
  if (
    operation !== "chat-term" &&
    operation !== "chat-term-confirm" &&
    operation !== "chat-term-remove"
  )
    return undefined;
  const term = termsOf(log.events).find((each) => each.id === body["term"]);
  if (!term) throw new Error("This term has been replaced. Reload the page.");
  const call = { kind: "call", by: "person" } as const;
  if (operation === "chat-term-remove")
    return Promise.resolve({ id: log.put({ ...call, tool: "term-remove", term: term.id }).id });
  if (operation === "chat-term-confirm")
    return Promise.resolve({ id: log.put({ ...call, tool: "term-confirm", term: term.id }).id });
  const means = typeof body["means"] === "string" ? body["means"].trim() : "";
  if (means === "") throw new Error("Write what the word means.");
  const made = log.put({
    ...call,
    tool: "term",
    word: term.word,
    means,
    from: term.from,
    ...(term.area !== null ? { area: term.area } : {}),
    replaces: term.id,
  });
  return Promise.resolve({ id: made.id });
}
