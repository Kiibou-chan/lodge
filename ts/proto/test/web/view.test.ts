import { describe, expect, test } from "bun:test";
import type { Chat, ChatEvent } from "../../web/api/chat.ts";
import { viewOf } from "../../web/screens/chat/view.ts";

const at = "2026-01-01T10:00:00Z";
const chat = (events: readonly ChatEvent[]): Chat => ({
  project: "seed-shelf",
  agent: "Garden planner",
  state: "idle",
  status: "Ready",
  events,
  threads: {},
  seen: [],
  rewindable: [],
});
const point = {
  kind: "call",
  by: "session",
  tool: "open-point",
  at,
  id: "shelf-material",
  text: "What should the seed shelf be made of?",
  choices: ["Pine", "Cedar"],
} as const satisfies ChatEvent;
const answer = {
  kind: "call",
  by: "person",
  tool: "respond",
  at,
  id: "mira-answer",
  answers: [{ point: point.id, text: "Pine\nUse the offcuts." }],
} as const satisfies ChatEvent;

describe("viewOf", () => {
  test("shows the choice and the author's words when she answers a point", () => {
    const view = viewOf(chat([point, answer]));
    expect(view.points).toMatchObject([
      { id: point.id, state: "answered", answer: "Pine\nUse the offcuts." },
    ]);
    expect(view.items.find((item) => item.id === answer.id)).toMatchObject({
      kind: "answers",
      answers: [{ question: point.text, picks: ["Pine"], own: "Use the offcuts." }],
    });
  });

  test("keeps explicitly addressed messages and open points in their own chat", () => {
    const projectMessage = {
      kind: "message",
      by: "person",
      at,
      id: "garden",
      text: "Plan the garden storage.",
    } as const;
    const planMessage = {
      ...projectMessage,
      id: "shelf",
      thread: "shelf-plan",
      text: "Start with the seed shelf.",
    };
    const source = chat([projectMessage, planMessage, { ...point, thread: "shelf-plan" }]);
    const project = viewOf(source);
    const plan = viewOf(source, "shelf-plan");
    expect(project.items.filter((item) => item.kind === "message").map((item) => item.id)).toEqual([
      projectMessage.id,
    ]);
    expect(plan.items.filter((item) => item.kind === "message").map((item) => item.id)).toEqual([
      planMessage.id,
    ]);
    expect(project.points).toEqual([]);
    expect(plan.points).toMatchObject([{ id: point.id, state: "open" }]);
    expect(project.askedIn.get("shelf-plan")).toBe(1);
  });

  test("clears the name suggestion when the author keeps the project name", () => {
    const suggestion = {
      kind: "call",
      by: "session",
      at,
      id: "shelf-name",
      tool: "name-suggest",
      name: "Garden storage",
    } as const;
    expect(viewOf(chat([suggestion])).suggested).toMatchObject({ name: suggestion.name });
    expect(
      viewOf(
        chat([
          suggestion,
          {
            kind: "call",
            by: "person",
            at,
            id: "keep-name",
            tool: "name-dismiss",
            of: suggestion.id,
          },
        ]),
      ).suggested,
    ).toBeNull();
  });

  test("shows a term as a quiet line, and what the author did to it", () => {
    const term = {
      kind: "call",
      by: "session",
      tool: "term",
      at,
      id: "tray",
      word: "tray",
      means: "A flat box that holds seedlings.",
      from: [],
    } as const satisfies ChatEvent;
    const changed = {
      ...term,
      by: "person",
      id: "tray-again",
      means: "A lidded box.",
      replaces: term.id,
    } as const satisfies ChatEvent;
    const confirmed = {
      kind: "call",
      by: "person",
      tool: "term-confirm",
      at,
      id: "tray-ok",
      term: changed.id,
    } as const satisfies ChatEvent;
    const removed = {
      kind: "call",
      by: "person",
      tool: "term-remove",
      at,
      id: "tray-gone",
      term: changed.id,
    } as const satisfies ChatEvent;
    const unknown = { ...confirmed, id: "tray-lost", term: "c-404" } as const;
    const texts = viewOf(chat([term, changed, confirmed, removed, unknown])).items.map((item) =>
      item.kind === "notice" ? item.text : null,
    );
    expect(texts).toEqual([
      "Defined the term “tray”: A flat box that holds seedlings.",
      "You changed what “tray” means: A lidded box.",
      "You approved what “tray” means.",
      "You removed the term “tray”.",
      "You approved a term's meaning.",
    ]);
  });

  test("a proposal that a later one of the same operation and value replaced reads as withdrawn", () => {
    const propose = (id: string, operation: string, value: string, thread = "shelf") =>
      ({
        kind: "call",
        by: "session",
        tool: "propose",
        at,
        id,
        thread,
        operation,
        value,
        title: "Shape",
        text: "",
      }) as unknown as ChatEvent;
    const view = viewOf(
      chat([
        propose("old", "shape", "shelf"),
        propose("other-value", "shape", "bed"),
        propose("contract", "contract", "shelf"),
        propose("new", "shape", "shelf"),
      ]),
      "shelf",
    );
    const state = (id: string) =>
      (view.items.find((item) => item.id === id) as { state?: string } | undefined)?.state;
    expect(state("old")).toBe("withdrawn");
    expect(state("new")).toBe("asks");
    expect(state("other-value")).toBe("asks");
    expect(state("contract")).toBe("asks");
  });
});
