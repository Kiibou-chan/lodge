import { describe, expect, test } from "bun:test";
import { link, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { temporary, withEnvironment } from "../fixture.ts";

describe("settings snapshots", () => {
  test("replaces a complete snapshot while leaving the previous inode intact", () =>
    temporary((cache) =>
      withEnvironment({ XDG_CACHE_HOME: cache }, async () => {
        const { settingKeep } = await import("../../../server/settings/keep.ts");
        const original = { values: { garden: { plan: "seed shelf" } }, areas: {} };
        const revised = { values: { garden: { plan: "garden bed" } }, areas: {} };
        const snapshot = join(cache, "lodge-prototype", "settings.json");
        const previous = join(cache, "previous.json");
        await settingKeep.save(original);
        await link(snapshot, previous);
        await settingKeep.save(revised);
        expect(await settingKeep.all()).toEqual(revised);
        expect(JSON.parse(await readFile(previous, "utf8"))).toEqual(original);
        await writeFile(snapshot, '{"values":');
        await expect(settingKeep.all()).rejects.toThrow("Could not read settings.json");
      }),
    ));
});
