import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type ChatLog, chatLog, threadOf } from "../../server/chats/log.ts";
import type { Turn } from "../../server/chats/runner.ts";
import type { Seeder } from "../../server/seed/agent.ts";

export function garden() {
  const log = chatLog("garden");
  const bed = plan(log, "Seed bed");
  const shelf = plan(log, "Seed shelf");
  return { log, bed, shelf };
}

function plan(log: ChatLog, name: string) {
  const part = log.put({
    kind: "call",
    by: "session",
    tool: "part",
    name,
    text: name,
    records: [],
    points: [],
  }).id;
  log.put({ kind: "call", by: "person", tool: "part-plan", part, task: `task-${part}` });
  return { ...threadOf(log, part), thread: part };
}

export function row(log: ChatLog, sub = false) {
  return log.put({
    kind: "call",
    by: "session",
    tool: "step",
    part: log.thread ?? "",
    name: "Label packets",
    text: "Label each packet",
    shows: "Packets carry labels",
    ...(sub ? { sub: true } : {}),
  }).id;
}

export function propose(log: ChatLog, operation: "plan" | "contract" | "task-new") {
  return log.put({
    kind: "call",
    by: "session",
    tool: "propose",
    operation,
    title: "Sort seeds",
    text: "Sort seeds into trays",
    value: log.thread ?? "Sort seeds",
  }).id;
}

export function seeder(agent: Seeder["agent"] = async () => ({})): Seeder {
  return { agent, person: async () => ({}) } as unknown as Seeder;
}

export function turn(ended: Promise<string | null>): Turn {
  return {
    ended,
    stop() {},
    conversation: "garden-turn",
    rules: "garden-rules",
    instructions: "",
    prompt: "",
    resumed: false,
    ran: { model: "test", effort: null },
  };
}

export function writeContract(log: ChatLog, text = "Packets carry labels.") {
  return log.put({
    kind: "call",
    by: "session",
    tool: "contract",
    of: log.thread ?? "",
    lines: [{ text, from: [] }],
  }).id;
}

export function approveContract(log: ChatLog) {
  writeContract(log);
  log.put({
    kind: "call",
    by: "person",
    tool: "answer",
    proposal: propose(log, "contract"),
    accept: true,
    made: null,
  });
}

export async function temporary<T>(use: (folder: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), "lodge-garden-"));
  try {
    return await use(folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
