import { describe, expect, test } from "bun:test";
import { toolsForTurn } from "../../server/chats/turnCredential.ts";
import { buildThread } from "../../shared/building.ts";

const names = (thread: string | null) =>
  toolsForTurn(thread, false, false).map((tool) => tool.name);

describe("the tools of a turn by the kind of chat", () => {
  test("a build chat has the coordinator's tools, the answer cards, and records", () => {
    const own = names(buildThread("p1"));
    for (const name of ["build-steps", "build-step", "build-answer", "build-accept", "build-pass"])
      expect(own).toContain(name);
    for (const name of ["talk-ask", "add", "say", "spec"]) expect(own).toContain(name);
  });

  test("a build chat has no planning or project tool, and no open points or proposals", () => {
    const own = names(buildThread("p1"));
    for (const name of ["step", "decide", "talk-say", "pass-on", "part", "chat-read", "open-point"])
      expect(own).not.toContain(name);
    for (const name of ["propose", "contract", "settle-point", "term"])
      expect(own).not.toContain(name);
  });

  test("the other chats have no build tool", () => {
    for (const thread of [null, "p1"])
      expect(names(thread).filter((name) => name.startsWith("build-"))).toEqual([]);
  });

  test("a planning chat keeps its planning tools", () => {
    expect(names("p1")).toContain("talk-ask");
    expect(names("p1")).toContain("decide");
  });

  test("talk-say takes the words that name its matter, and does not require them", () => {
    const say = toolsForTurn("p1", false, false).find((tool) => tool.name === "talk-say");
    expect(say?.inputSchema.properties).toHaveProperty("about");
    expect(say?.inputSchema.required).not.toContain("about");
  });
});
