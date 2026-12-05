import { describe, expect, test } from "bun:test";
import { needsIn } from "../../server/chats/needs.ts";
import { garden } from "./fixtures.ts";

describe("plan dependencies", () => {
  test("accepts a known part and refuses a circular dependency", () => {
    const { log, bed, shelf } = garden();
    const needsShelf = [{ on: shelf.thread, of: "contract" }] as const;
    expect(needsIn(log, needsShelf, bed.thread, "part")).toEqual(needsShelf);
    log.put({
      kind: "call",
      by: "session",
      tool: "part-edit",
      part: bed.thread ?? "",
      needs: [{ on: shelf.thread ?? "", of: "contract" }],
    });
    expect(() => needsIn(log, [{ on: bed.thread, of: "shape" }], shelf.thread, "part")).toThrow(
      "ring",
    );
  });

  test("refuses a dependency on an unknown part", () => {
    const { log, bed } = garden();
    expect(() => needsIn(log, [{ on: "greenhouse", of: "built" }], bed.thread, "part")).toThrow(
      "no other part",
    );
  });
});
