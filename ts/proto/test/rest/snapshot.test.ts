import { describe, expect, test } from "bun:test";
import { mkdir, readdir, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { temporary, withEnvironment } from "./fixture.ts";

describe("snapshot writes", () => {
  test("serialises writes to the same file in request order", () =>
    temporary((cache) =>
      withEnvironment({ XDG_CACHE_HOME: cache }, async () => {
        const { snapshot } = await import("../../server/snapshot.ts");
        const first = snapshot("shelf.json", { jars: 0 });
        const second = snapshot("shelf.json", { jars: 0 });
        expect(await first.read()).toEqual({ jars: 0 });
        await Promise.all([
          first.save({ jars: 1 }),
          second.save({ jars: 2 }),
          first.save({ jars: 3 }),
        ]);
        expect(await second.read()).toEqual({ jars: 3 });
        expect(await readdir(join(cache, "lodge-prototype"))).toEqual(["shelf.json"]);
      }),
    ));

  test("cleans up a failed replacement and allows the next write", () =>
    temporary((cache) =>
      withEnvironment({ XDG_CACHE_HOME: cache }, async () => {
        const { snapshot } = await import("../../server/snapshot.ts");
        const store = snapshot("shelf.json", { jars: 0 });
        const folder = join(cache, "lodge-prototype");
        const blocking = join(folder, "shelf.json");
        await mkdir(blocking, { recursive: true });
        await expect(store.save({ jars: 1 })).rejects.toThrow();
        expect(await readdir(folder)).toEqual(["shelf.json"]);
        await rmdir(blocking);
        await store.save({ jars: 2 });
        expect(await store.read()).toEqual({ jars: 2 });
      }),
    ));
});
