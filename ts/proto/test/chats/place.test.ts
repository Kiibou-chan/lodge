import { describe, expect, test } from "bun:test";
import { threadOf } from "../../server/chats/log.ts";
import { wrongChat } from "../../server/chats/place.ts";
import { buildThread } from "../../shared/building.ts";
import { approveContract, garden, propose, row } from "./fixtures.ts";

describe("planning chat ownership", () => {
  test("a parent only writes a subpart contract before the subpart has its own plan", () => {
    const { bed } = garden();
    const subpart = row(bed, true);
    const body = { tool: "contract", of: subpart };
    expect(wrongChat(bed, body)).toBeNull();
    approveContract(bed);
    const proposal = propose(bed, "plan");
    bed.put({
      kind: "call",
      by: "person",
      tool: "answer",
      proposal,
      accept: true,
      made: "task-bed",
      tasks: { [subpart]: "task-shelf" },
    });
    expect(wrongChat(bed, body)).toContain("own planning chat");
  });

  test("a term is recorded in the project's chat and not in a plan's", () => {
    const { log, bed } = garden();
    const body = { tool: "term", word: "tray", means: "A flat box." };
    expect(wrongChat(log, body)).toBeNull();
    expect(wrongChat(bed, body)).toContain("pass-on");
  });
});

describe("the build chat", () => {
  const coordinator = () => {
    const { log, bed } = garden();
    return { log, bed, build: threadOf(log, buildThread(bed.thread)) };
  };

  test("its tools are the coordinator's, and refused in the other chats", () => {
    const { log, bed, build } = coordinator();
    const body = { tool: "build-step", step: "s1" };
    expect(wrongChat(build, body)).toBeNull();
    expect(wrongChat(log, body)).toContain("build chat");
    expect(wrongChat(bed, body)).toContain("build chat");
  });

  test("planning and project tools are refused in it", () => {
    const { build } = coordinator();
    for (const tool of [
      "step",
      "decide",
      "shape",
      "talk-say",
      "pass-on",
      "part",
      "term",
      "propose",
    ])
      expect(wrongChat(build, { tool, operation: "plan" })).toContain("build chat");
    for (const tool of ["talk-ask", "add", "say", "build-steps"])
      expect(wrongChat(build, { tool })).toBeNull();
  });
});
