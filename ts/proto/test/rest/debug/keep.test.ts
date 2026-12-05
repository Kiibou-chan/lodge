import { describe, expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { debugDesk } from "../../../server/debug/desk.ts";
import { temporary, withEnvironment } from "../fixture.ts";

describe("debug store", () => {
  test("refuses a project name that would read a trace outside the debug folder", () =>
    temporary((cache) =>
      withEnvironment({ XDG_CACHE_HOME: cache }, async () => {
        const root = join(cache, "lodge-prototype");
        await mkdir(join(root, "debug"), { recursive: true });
        await writeFile(join(root, "shelf.jsonl"), '{"kind":"failed","text":"seed shelf"}\n');
        const { debugKeep } = await import("../../../server/debug/keep.ts");
        await expect(
          debugDesk(debugKeep).answer("debug-read", { project: "../shelf" }),
        ).rejects.toThrow("name of an existing project");
      }),
    ));
});
