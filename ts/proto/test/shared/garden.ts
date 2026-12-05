import { type ChatLog, chatLog } from "../../server/chats/log.ts";

// A made-up garden project whose "Seed shelf" part has a finished plan of two steps: the
// contract, the plan, and the shape of the code all have her go, so the first step is ready.
export function gardenPlan(skip?: "shape"): {
  log: ChatLog;
  part: string;
  sort: string;
  label: string;
} {
  const log = chatLog("garden");
  const session = { kind: "call", by: "session" } as const;
  const person = { kind: "call", by: "person" } as const;
  const part = log.put({ ...session, tool: "part", name: "Seed shelf", text: "Sort seeds." }).id;
  log.put({ ...person, tool: "part-plan", part, task: "plan-chat" });
  const sort = log.put({
    ...session,
    tool: "step",
    part,
    name: "Sort seeds",
    text: "Sort the seeds.",
    shows: "Seeds are sorted",
  }).id;
  const label = log.put({
    ...session,
    tool: "step",
    part,
    name: "Label seeds",
    text: "Label sorted seeds.",
    shows: "Seeds carry labels",
    after: [sort],
  }).id;
  log.put({ ...session, tool: "contract", of: part, lines: [{ text: "Sort seeds.", from: [] }] });
  for (const operation of ["contract", "plan", "shape"] as const) {
    if (operation === skip) continue;
    const proposal = log.put({
      ...session,
      tool: "propose",
      operation,
      title: `The ${operation}`,
      value: part,
      text: "Ready.",
    }).id;
    log.put({ ...person, tool: "answer", proposal, accept: true, made: null });
  }
  return { log, part, sort, label };
}
