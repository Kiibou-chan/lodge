import { buildDesk } from "../../server/builds/desk.ts";
import type { ChatEvent } from "../../server/chats/types.ts";
import { at, call } from "./fixtures.ts";

export async function deskFixture(path: string) {
  const session = { kind: "call", by: "session" } as const;
  const step = { ...session, tool: "step", part: "part", shows: "Seeds are sorted" } as const;
  const events: ChatEvent[] = [
    call("part", { ...session, tool: "part", name: "Seed shelf", text: "Sort seeds." }),
    call("root", { ...session, tool: "part-plan", part: "part", task: "plan-chat" }),
    call("row", { ...step, name: "Sort seeds", text: "Sort the seeds." }),
    call("later", { ...step, name: "Label seeds", text: "Label sorted seeds.", after: ["row"] }),
    call("contract", {
      ...session,
      tool: "contract",
      of: "part",
      lines: [{ text: "Sort seeds.", from: [] }],
    }),
    call("contract-proposal", {
      ...session,
      tool: "propose",
      operation: "contract",
      title: "Sort seeds",
      value: "part",
      text: "Sort.",
    }),
    call("contract-go", {
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: "contract-proposal",
      accept: true,
      made: null,
    }),
    call("proposal", {
      ...session,
      tool: "propose",
      operation: "plan",
      title: "Build the shelf",
      value: "part",
      text: "Sort and label.",
    }),
    call("go", {
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: "proposal",
      accept: true,
      made: null,
    }),
    call("shape-proposal", {
      ...session,
      tool: "propose",
      operation: "shape",
      title: "Files for the shelf",
      value: "part",
      text: "One file.",
    }),
    call("shape-go", {
      kind: "call",
      by: "person",
      tool: "answer",
      proposal: "shape-proposal",
      accept: true,
      made: null,
    }),
  ];
  const outcome = Promise.withResolvers<ChatEvent>();
  const deps: Parameters<typeof buildDesk>[0] = {
    events: () => events,
    note: (_key, event) => {
      const placed = call(`event-${events.length}`, event);
      events.push(placed);
      if (placed.kind === "call" && placed.tool === "built") outcome.resolve(placed);
    },
    folder: () => path,
    statement: async () => "",
    label: () => "Seed shelf",
    live: true,
    pages: {
      began: async () => ({ at, kind: "began", step: "row", model: "fixture" }),
      heard: () => {},
      waits: async () => 0,
      brief: async () => [],
    },
  };
  const workingCopy = async () => ({ path, branch: "lodge/seed-shelf" });
  return { buildDesk, deps, events, outcome, workingCopy };
}
