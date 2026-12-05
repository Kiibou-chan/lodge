import { describe, expect, test } from "bun:test";
import { chatLog } from "../../server/chats/log.ts";
import { sessionCall } from "../../server/chats/session.ts";
import { termAct, termCall } from "../../server/chats/termCalls.ts";
import { sessionTools } from "../../server/chats/tools.ts";
import { termsOf } from "../../shared/terms.ts";
import { seeder } from "./fixtures.ts";

function shelf() {
  const log = chatLog("shelf");
  const said = log.put({ kind: "message", by: "person", text: "A tray is a flat box." }).id;
  log.put({
    kind: "call",
    by: "session",
    tool: "add",
    record: "d-1",
    entry: "s-1",
    title: "Trays are labelled",
    text: "Each tray has a name.",
    area: "Beds",
    basis: "said",
  });
  return { log, said };
}
const tray = { tool: "term", word: "tray", means: "A flat box that holds seedlings.", from: [] };

describe("the session records a term", () => {
  test("writes the word, its meaning, and where it comes from into the chat", () => {
    const { log, said } = shelf();
    const made = termCall(log, { ...tray, from: [said, "d-1"], area: "Beds" }) as { id: string };
    expect(log.events.at(-1)).toMatchObject({
      id: made.id,
      kind: "call",
      by: "session",
      tool: "term",
      word: "tray",
      means: "A flat box that holds seedlings.",
      from: [said, "d-1"],
      area: "Beds",
    });
  });

  test("answers undefined for another tool", () => {
    expect(termCall(shelf().log, { tool: "todo" })).toBeUndefined();
  });

  test("takes an entry of a record as a source too", () => {
    const { log } = shelf();
    expect(() => termCall(log, { ...tray, from: ["s-1"] })).not.toThrow();
  });

  test("refuses a source that is not in the chat", () => {
    const { log } = shelf();
    expect(() => termCall(log, { ...tray, from: ["d-9"] })).toThrow(
      "no record or entry d-9 in this chat",
    );
  });

  test("refuses a word or a meaning left empty", () => {
    const { log } = shelf();
    expect(() => termCall(log, { ...tray, word: " " })).toThrow('term needs "word" as text');
    expect(() => termCall(log, { ...tray, means: "" })).toThrow('term needs "means" as text');
  });

  test("refuses a second current term with the same word in any case", () => {
    const { log } = shelf();
    const first = termCall(log, tray) as { id: string };
    expect(() => termCall(log, { ...tray, word: "Tray" })).toThrow(
      `${first.id} is the term “tray” already: give "replaces": "${first.id}" to correct its meaning`,
    );
  });

  test("takes a second term with the same word where it replaces the first", () => {
    const { log } = shelf();
    const first = termCall(log, tray) as { id: string };
    const second = termCall(log, { ...tray, means: "A lidded box.", replaces: first.id }) as {
      id: string;
    };
    expect(termsOf(log.events).map((each) => each.id)).toEqual([second.id]);
  });

  test("refuses the plural or the singular of a current term's word, and spacing", () => {
    const { log } = shelf();
    const first = termCall(log, { ...tray, word: "seed shelf" }) as { id: string };
    expect(() => termCall(log, { ...tray, word: "seed shelfs" })).toThrow(
      `${first.id} is the term`,
    );
    expect(() => termCall(log, { ...tray, word: "Seed   Shelf" })).toThrow(
      `${first.id} is the term`,
    );
    expect(() => termCall(log, { ...tray, word: "seed shelves" })).not.toThrow();
    expect(() => termCall(log, { ...tray, word: "seed shelfs", replaces: first.id })).not.toThrow();
  });

  test("refuses a word of one letter or without a letter", () => {
    const { log } = shelf();
    expect(() => termCall(log, { ...tray, word: "a" })).toThrow(
      'term needs "word" with two characters or more',
    );
    expect(() => termCall(log, { ...tray, word: "--" })).toThrow("letter");
  });

  test("refuses a source that was taken back or is empty", () => {
    const { log, said } = shelf();
    log.put({
      kind: "call",
      by: "person",
      tool: "take-back",
      what: "x",
      plan: "p",
      text: "",
      also: [],
      events: [said],
      branches: [],
      keep: false,
    } as never);
    expect(() => termCall(log, { ...tray, from: [said] })).toThrow(`no record or entry ${said}`);
    expect(() => termCall(log, { ...tray, from: [""] })).toThrow("no record or entry");
  });

  test("a stale replaces tells the session to read the terms again", () => {
    const { log } = shelf();
    expect(() => termCall(log, { ...tray, replaces: "c-99" })).toThrow("chat-terms");
  });

  test("refuses to replace a term that is not there or is replaced already", () => {
    const { log } = shelf();
    expect(() => termCall(log, { ...tray, replaces: "c-99" })).toThrow(
      "no current term c-99 in this chat",
    );
    const first = termCall(log, tray) as { id: string };
    termCall(log, { ...tray, means: "two", replaces: first.id });
    expect(() => termCall(log, { ...tray, means: "three", replaces: first.id })).toThrow(
      `no current term ${first.id} in this chat`,
    );
  });

  test("is a call of the session in the project's chat", async () => {
    const { log } = shelf();
    const made = (await sessionCall(sessionTools(seeder(), log), log, tray)) as { id: string };
    expect(termsOf(log.events).map((each) => each.id)).toEqual([made.id]);
  });
});

describe("the person settles a term", () => {
  const settle = (log: ReturnType<typeof chatLog>, operation: string, body: object) =>
    termAct(log, operation, { project: "shelf", ...body });

  test("changing the meaning replaces the term and is settled by her", () => {
    const { log } = shelf();
    const first = termCall(log, { ...tray, area: "Beds", from: ["d-1"] }) as { id: string };
    settle(log, "chat-term", { term: first.id, means: "A lidded box." });
    const [now] = termsOf(log.events);
    expect(now).toMatchObject({
      word: "tray",
      means: "A lidded box.",
      area: "Beds",
      from: ["d-1"],
      settled: { by: "you" },
    });
    expect(now?.earlier.map((each) => each.id)).toEqual([first.id]);
    expect(log.events.at(-1)).toMatchObject({ by: "person", tool: "term", replaces: first.id });
  });

  test("confirming keeps the meaning and is settled by her", () => {
    const { log } = shelf();
    const first = termCall(log, tray) as { id: string };
    settle(log, "chat-term-confirm", { term: first.id });
    expect(termsOf(log.events)[0]).toMatchObject({
      means: "A flat box that holds seedlings.",
      settled: { by: "you" },
    });
  });

  test("removing a term retires it, and its word can be defined again", () => {
    const { log } = shelf();
    const first = termCall(log, tray) as { id: string };
    settle(log, "chat-term-remove", { term: first.id });
    expect(termsOf(log.events)).toEqual([]);
    expect(() => termCall(log, tray)).not.toThrow();
    expect(() => settle(log, "chat-term-remove", { term: first.id })).toThrow("Reload the page");
  });

  test("a term that was replaced meanwhile asks for a reload", () => {
    const { log } = shelf();
    const first = termCall(log, tray) as { id: string };
    termCall(log, { ...tray, means: "two", replaces: first.id });
    expect(() => settle(log, "chat-term-confirm", { term: first.id })).toThrow(
      "This term has been replaced. Reload the page.",
    );
    expect(() => settle(log, "chat-term", { term: first.id, means: "x" })).toThrow(
      "This term has been replaced. Reload the page.",
    );
  });

  test("a meaning left empty is refused", () => {
    const { log } = shelf();
    const first = termCall(log, tray) as { id: string };
    expect(() => settle(log, "chat-term", { term: first.id, means: "  " })).toThrow(
      "Write what the word means.",
    );
  });

  test("answers undefined for another operation", () => {
    expect(settle(shelf().log, "chat-todo-add", {})).toBeUndefined();
  });
});
