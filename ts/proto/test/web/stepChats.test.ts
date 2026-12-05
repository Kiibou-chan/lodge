import { expect, test } from "bun:test";
import type { Chat, ChatEvent } from "../../web/api/chat.ts";
import { viewOf } from "../../web/screens/chat/view.ts";

const at = "2026-01-01T10:00:00Z";
const part = "shelf";
let count = 0;
const events: ChatEvent[] = [];
const put = (event: Record<string, unknown>) => {
  count += 1;
  const id = `e-${count}`;
  events.push({ at, id, thread: part, ...event } as unknown as ChatEvent);
  return id;
};
const message = (by: "person" | "session", step?: string) =>
  put({ kind: "message", by, text: `${by} ${count}`, ...(step ? { step } : {}) });
const approve = (operation: string) => {
  const proposal = put({ kind: "call", by: "session", tool: "propose", operation, value: part });
  put({ kind: "call", by: "person", tool: "answer", proposal, accept: true });
};

const chat = (): Chat => ({
  project: "seed-shelf",
  agent: "Garden planner",
  state: "idle",
  status: "Ready",
  events,
  threads: {},
  seen: [],
  rewindable: [],
});

// Entries of each step's chat, and of the whole plan's chat, for this plan.
const COUNTS = [4, 3, 3, 10];
test("a plan with three steps done shows each step's chat only its own messages", () => {
  put({
    kind: "call",
    by: "session",
    tool: "part",
    name: "Seed shelf",
    text: "Keep seeds.",
    thread: undefined,
  });
  put({ kind: "call", by: "person", tool: "part-plan", part, task: "t", thread: undefined });
  const contract = [message("person"), message("session")];
  approve("contract");
  const steps = [message("person"), message("session")];
  put({
    kind: "call",
    by: "session",
    tool: "step",
    part,
    name: "List",
    text: "List.",
    shows: "A list.",
  });
  approve("plan");
  const shape = [message("session"), message("person")];
  put({ kind: "call", by: "session", tool: "shape", of: part, files: [] });
  approve("shape");
  const late = message("person", "contract");
  const ids = (step?: "contract" | "plan" | "shape") =>
    viewOf(chat(), part, step)
      .items.filter((item) => item.kind === "message")
      .map((item) => item.id);
  expect(ids("contract")).toEqual([...contract, late]);
  expect(ids("plan")).toEqual(steps);
  expect(ids("shape")).toEqual(shape);
  const shown = (step?: "contract" | "plan" | "shape") => viewOf(chat(), part, step).items.length;
  expect([shown("contract"), shown("plan"), shown("shape"), shown()]).toEqual(COUNTS);
  expect(ids()).toEqual([...contract, ...steps, ...shape, late]);
});
