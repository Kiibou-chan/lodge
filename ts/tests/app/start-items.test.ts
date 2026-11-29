import { expect, test } from "bun:test";
import {
  agent,
  answerStart,
  Conflict,
  Forbidden,
  LodgeError,
  NotFound,
  person,
  WaitingKind,
  withStarts,
} from "#app";
import { MemoryStartItems } from "./start-fakes.ts";
import { MemoryTasks } from "./task-fakes.ts";

const AT = "2026-10-29T09:30:00+01:00";
async function seeded(title = "Draw the page", step = "sketch") {
  const tasks = new MemoryTasks(new Map([["work", new Set(["ada", "bea"])]]));
  for (const [id, assignee] of [
    ["k-tap000", "ada"],
    ["k-sab000", "ada"],
    ["k-beas00", "bea"],
  ] as const)
    await tasks.change("work", person("ada"), {
      change: "created",
      id,
      title,
      text: "",
      kind: "task",
      parent: null,
      assignee,
      step,
      builtFrom: null,
    });
  const starts = new MemoryStartItems(tasks);
  const none = { waitingFor: async () => [] };
  const listFor = (who: string) => withStarts(none, starts, tasks).waitingFor("work", who);
  return { tasks, starts, listFor };
}
const HELD = {
  task: "k-sab000",
  agent: "claude-code",
  starter: "r-sess00",
  root: "k-tap000",
  reason: "held",
} as const;

test("start_and_started_items_wait_for_the_task's_assignee_only", async () => {
  const { starts, listFor } = await seeded();
  await starts.wait("work", HELD);
  await starts.flag("work", "k-sab000", "claude-code", "r-sess00", "k-tap000", "r-sess01");
  await starts.wait("work", { ...HELD, task: "k-beas00" });
  expect((await listFor("ada")).map((i) => i.kind)).toEqual([
    WaitingKind.START,
    WaitingKind.STARTED,
  ]);
  expect((await listFor("bea")).map((i) => [i.kind, i.task?.id])).toEqual([
    [WaitingKind.START, "k-beas00"],
  ]);
});
test("a_start_item_shows_the_task_agent_starter_and_reason_and_keeps_its_root", async () => {
  const { starts, listFor } = await seeded();
  const id = await starts.wait("work", HELD);
  expect(await listFor("ada")).toEqual([
    {
      project: "work",
      kind: WaitingKind.START,
      item: id,
      step: null,
      agent: "claude-code",
      starter: "r-sess00",
      root: "k-tap000",
      reason: "held",
      question: "r-sess00 asks to start a claude-code session on k-sab000; it is held for you",
      options: [],
      about: { id: "k-sab000", title: "Draw the page" },
      task: { id: "k-sab000", title: "Draw the page", step: "sketch" },
      by: "r-sess00",
      at: AT,
      answers: [
        { operation: "start-accept", fields: { project: "work", item: id }, needs: ["seen"] },
        { operation: "start-dismiss", fields: { project: "work", item: id }, needs: [] },
      ],
    },
  ]);
});
test("the_person's_own_start_waiting_for_a_runner_names_the_person", async () => {
  const { starts, listFor } = await seeded();
  await starts.wait("work", { ...HELD, starter: "person", root: "k-sab000", reason: "no-runner" });
  const [item] = await listFor("ada");
  expect(item).toMatchObject({
    by: "ada",
    starter: "person",
    root: "k-sab000",
    reason: "no-runner",
    question: "ada asks to start a claude-code session on k-sab000; no runner of yours is online",
  });
});
test("a_started_item_shows_its_session_as_started_and_not_yet_confirmed", async () => {
  const { starts, listFor } = await seeded();
  const id = await starts.flag("work", "k-sab000", "codex", "r-sess00", "k-tap000", "r-sess01");
  expect(await listFor("ada")).toEqual([
    {
      project: "work",
      kind: WaitingKind.STARTED,
      item: id,
      step: null,
      agent: "codex",
      starter: "r-sess00",
      root: "k-tap000",
      session: "r-sess01",
      question:
        "r-sess00 started codex session r-sess01 on k-sab000; it runs, not yet confirmed by you",
      options: [],
      about: { id: "k-sab000", title: "Draw the page" },
      task: { id: "k-sab000", title: "Draw the page", step: "sketch" },
      by: "r-sess00",
      at: AT,
      answers: [{ operation: "start-confirm", fields: { project: "work", item: id }, needs: [] }],
    },
  ]);
});
test("a_start_item_shows_the_agent_written_title_and_step_cleaned", async () => {
  const hidden = (code: number) => String.fromCodePoint(code);
  const { starts, listFor } = await seeded(
    `Draw${hidden(0x202e)} the page${hidden(0x200b)}`,
    `sk${hidden(0x200d)}etch${hidden(0xfe0f)}`,
  );
  await starts.wait("work", HELD);
  const [item] = await listFor("ada");
  expect(item?.about).toEqual({ id: "k-sab000", title: "Draw the page" });
  expect(item?.task).toEqual({ id: "k-sab000", title: "Draw the page", step: "sketch" });
});
test("a_closed_item_leaves_the_list", async () => {
  const { starts, listFor } = await seeded();
  const id = await starts.wait("work", HELD);
  await starts.close("work", id, "dismissed");
  expect(await listFor("ada")).toEqual([]);
});
test("answer_start_dismisses_a_start_and_confirms_a_started_item_once", async () => {
  const { starts, listFor } = await seeded();
  const held = await starts.wait("work", HELD);
  const flagged = await starts.flag(
    "work",
    "k-sab000",
    "codex",
    "r-sess00",
    "k-tap000",
    "r-sess01",
  );
  const ada = person("ada");
  await answerStart(starts, "work", ada, held, "dismissed");
  await answerStart(starts, "work", ada, flagged, "confirmed");
  expect(starts.items.map((i) => i.closed)).toEqual(["dismissed", "confirmed"]);
  await expect(answerStart(starts, "work", ada, held, "dismissed")).rejects.toThrow(NotFound);
  expect(await listFor("ada")).toEqual([]);
});
test("answer_start_refuses_the_wrong_kind_another_person_and_an_agent", async () => {
  const { starts } = await seeded();
  const held = await starts.wait("work", HELD);
  const flagged = await starts.flag(
    "work",
    "k-sab000",
    "codex",
    "r-sess00",
    "k-tap000",
    "r-sess01",
  );
  const ada = person("ada");
  await expect(answerStart(starts, "work", ada, held, "confirmed")).rejects.toThrow(Conflict);
  await expect(answerStart(starts, "work", ada, flagged, "dismissed")).rejects.toThrow(Conflict);
  await expect(answerStart(starts, "work", person("bea"), held, "dismissed")).rejects.toThrow(
    Forbidden,
  );
  await expect(
    answerStart(
      starts,
      "work",
      agent(null, { id: "r-sess00", task: "k-tap000" }),
      held,
      "dismissed",
    ),
  ).rejects.toThrow(Forbidden);
  expect(starts.items.map((i) => i.closed)).toEqual([null, null]);
});
test("a_start_item_stays_with_its_person_when_the_task_is_reassigned", async () => {
  const { starts, tasks, listFor } = await seeded();
  const id = await starts.wait("work", HELD);
  await tasks.change("work", agent(null, { id: "r-sess00", task: "k-tap000" }), {
    change: "assigned",
    id: "k-sab000",
    assignee: "bea",
  });
  expect((await listFor("ada")).map((i) => [i.kind, i.about?.id])).toEqual([
    [WaitingKind.START, "k-sab000"],
  ]);
  expect(await listFor("bea")).toEqual([]);
  await answerStart(starts, "work", person("ada"), id, "dismissed");
  expect(await listFor("ada")).toEqual([]);
});
test("the_fake_refuses_what_the_store_refuses", async () => {
  const { starts } = await seeded();
  await expect(
    starts.wait("work", { ...HELD, agent: "claude-code\nx" as "codex" }),
  ).rejects.toThrow(LodgeError);
  await expect(starts.wait("work", { ...HELD, starter: "ada" })).rejects.toThrow(LodgeError);
  await expect(starts.wait("work", { ...HELD, task: "k-zzzzzz" })).rejects.toThrow(NotFound);
  expect(starts.items).toEqual([]);
});
