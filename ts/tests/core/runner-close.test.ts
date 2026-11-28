import { expect, test } from "bun:test";
import { CLOSE } from "#core";

test("each_close_meaning_has_its_own_code_used_by_both_ends", () => {
  expect(CLOSE).toEqual({
    stopping: 1001,
    failed: 1011,
    busy: 1013,
    versions: 4001,
    protocol: 4002,
    unknown: 4003,
    replaced: 4004,
    serverProof: 4005,
    silent: 4008,
    flood: 4009,
    notReading: 4010,
  });
  expect(new Set(Object.values(CLOSE)).size).toBe(Object.keys(CLOSE).length);
});
