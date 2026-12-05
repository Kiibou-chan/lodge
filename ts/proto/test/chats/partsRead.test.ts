import { describe, expect, test } from "bun:test";
import { partsRead } from "../../server/chats/partsRead.ts";
import { garden } from "./fixtures.ts";

describe("the parts of the roadmaps, as a session reads them", () => {
  test("names every part with its ID, its roadmap, how it stands, and its planning", () => {
    const { log, bed, shelf } = garden();
    expect(partsRead(log.events)).toEqual([
      {
        id: bed.thread,
        name: "Seed bed",
        roadmap: "features",
        standing: "proposed",
        planning: "planning",
        contract: [],
      },
      {
        id: shelf.thread,
        name: "Seed shelf",
        roadmap: "features",
        standing: "proposed",
        planning: "planning",
        contract: [],
      },
    ]);
  });

  test("gives the lines of a part's contract and leaves out a withdrawn part", () => {
    const { log, bed, shelf } = garden();
    log.put({
      kind: "call",
      by: "session",
      tool: "contract",
      of: bed.thread,
      lines: [{ text: "Beds are listed by row", from: [] }],
      elsewhere: [],
    });
    log.put({ kind: "call", by: "session", tool: "parts-withdraw", parts: [shelf.thread] });
    expect(partsRead(log.events)).toEqual([
      expect.objectContaining({ id: bed.thread, contract: ["Beds are listed by row"] }),
    ]);
  });
});
