import { describe, expect, test } from "bun:test";
import { deckOf, type Question } from "../../web/screens/talk/cards.ts";

const question = (
  key: string,
  closed: "reply" | "settled" | "withdrawn" | null = null,
): Question => ({
  key,
  text: `Which ${key}?`,
  would: "Blue labels",
  reply: closed === "reply" ? { text: "Green labels", way: 1 } : null,
  answered: closed === "settled",
  withdrawn: closed === "withdrawn",
});
const keys = (list: readonly Question[]) => list.map((each) => each.key);

describe("the deck of answer cards", () => {
  test("starts at the first unanswered question", () => {
    const deck = deckOf([question("colour", "reply"), question("size"), question("shelf")], null);
    expect(deck.current?.key).toBe("size");
    expect(deck.label).toBe("1 of 2");
  });
  test("skips questions she answered or a settled thing answered", () => {
    const deck = deckOf(
      [question("colour", "reply"), question("size", "settled"), question("shelf")],
      null,
    );
    expect(keys(deck.open)).toEqual(["shelf"]);
  });
  test("skips a question the session took back or asked afresh", () => {
    expect(keys(deckOf([question("colour", "withdrawn"), question("size")], null).open)).toEqual([
      "size",
    ]);
  });
  test("counts the position among the unanswered ones", () => {
    const list = [question("colour"), question("size", "reply"), question("shelf")];
    expect(deckOf(list, "shelf").label).toBe("2 of 2");
  });
  test("goes to the previous and the next unanswered question", () => {
    const list = [question("colour"), question("size", "reply"), question("shelf")];
    const deck = deckOf(list, "colour");
    expect(deck.previous).toBeNull();
    expect(deck.next?.key).toBe("shelf");
    const last = deckOf(list, "shelf");
    expect(last.previous?.key).toBe("colour");
    expect(last.next).toBeNull();
  });
  test("moves to the next unanswered question when the focused one is answered", () => {
    const list = [question("colour", "reply"), question("size"), question("shelf")];
    expect(deckOf(list, "colour").current?.key).toBe("size");
  });
  test("goes back to the first unanswered one when none follows the focused one", () => {
    const list = [question("colour"), question("size"), question("shelf", "reply")];
    expect(deckOf(list, "shelf").current?.key).toBe("colour");
  });
  test("starts at the first unanswered one when the focused key is gone", () => {
    expect(deckOf([question("colour")], "size").current?.key).toBe("colour");
  });
  test("has no card when everything is answered", () => {
    const deck = deckOf([question("colour", "reply")], null);
    expect(deck.current).toBeNull();
    expect(deck.count).toBe(0);
    expect(deck.label).toBe("");
  });
});
