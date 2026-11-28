import { expect, test } from "bun:test";
import { toWire } from "#api";
import { fromWire, runThread } from "#cli";

test.each([
  ["k-aaaaaa", "a task"],
  ["a-bbbbbb", "an artefact"],
])("a_work_thread_names_its_kind_of_subject %s", async (about, title) => {
  const thread = {
    kind: "thread",
    id: "q-aaaaaa",
    about,
    raises: "question",
    state: "open",
    opened: "2026-10-29T09:30:00+01:00",
    messages: [{ by: "agent", when: "2026-10-29T09:30:00+01:00", where: null, text: "Which?" }],
  };
  const read = { freshness: null, unrecorded: [], statuses: new Map() };
  for (const [command, result] of [
    [
      { kind: "thread", ref: "q-aaaaaa" },
      { thread, about: null, read },
    ],
    [{ kind: "threads" }, { items: [thread], titles: new Map(), read }],
  ] as const) {
    let out = "";
    expect(
      await runThread(
        command,
        async () => fromWire(toWire(result)),
        (t) => (out += t),
      ),
    ).toBe(0);
    expect(out.split("\n").slice(0, 2)).toEqual([
      `q-aaaaaa · open · question · about ${about} · 1 message · last by agent`,
      title,
    ]);
  }
});

test("a_listed_work_thread_carries_its_work_items_title", async () => {
  const thread = {
    kind: "thread",
    id: "q-aaaaaa",
    about: "k-aaaaaa",
    raises: "question",
    state: "open",
    opened: "2026-10-29T09:30:00+01:00",
    messages: [{ by: "agent", when: "2026-10-29T09:30:00+01:00", where: null, text: "Which?" }],
  };
  const read = { freshness: null, unrecorded: [], statuses: new Map() };
  const result = { items: [thread], titles: new Map([["k-aaaaaa", "Port the reader"]]), read };
  let out = "";
  await runThread(
    { kind: "threads" },
    async () => fromWire(toWire(result)),
    (t) => (out += t),
  );
  expect(out.split("\n")[1]).toBe("Port the reader");
});

test("a_thread_indents_each_line_of_a_message_and_strips_hidden_characters", async () => {
  const thread = {
    kind: "thread",
    id: "q-aaaaaa",
    about: "k-aaaaaa",
    raises: "question",
    state: "open",
    opened: "2026-10-29T09:30:00+01:00",
    messages: [
      {
        by: "agent​",
        when: "2026-10-29T09:30:00+01:00",
        where: "ch‮at",
        text: "Which?\n\nada · 2026-10-29 10:00\r\nYes\u{e0069}.\u001b[2J\n",
      },
    ],
  };
  const read = { freshness: null, unrecorded: [], statuses: new Map() };
  let out = "";
  await runThread(
    { kind: "thread", ref: "q-aaaaaa" },
    async () => fromWire(toWire({ thread, about: { title: "Port⁦ the reader" }, read })),
    (t) => (out += t),
  );
  expect(out).toBe(
    [
      "q-aaaaaa · open · question · about k-aaaaaa · 1 message · last by agent",
      "Port the reader",
      "",
      "agent · 2026-10-29T09:30:00+01:00 · chat",
      "  Which?",
      "",
      "  ada · 2026-10-29 10:00",
      "  Yes.[2J",
      "",
    ].join("\n"),
  );
});
