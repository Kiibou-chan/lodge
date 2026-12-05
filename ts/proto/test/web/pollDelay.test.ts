import { describe, expect, test } from "bun:test";
import { pollDelay } from "../../web/parts/pollDelay.ts";

describe("pollDelay", () => {
  test("waits for a slow read to settle before starting the poll delay", async () => {
    const read = Promise.withResolvers<string>();
    const pending = Symbol();
    const next = pollDelay(read.promise, 2000);
    expect(await Promise.race([next, Promise.resolve(pending)])).toBe(pending);
    read.resolve("The seed shelf");
    expect(await next).toBe(2000);
  });

  test("waits for a failed read before scheduling the retry", async () => {
    const read = Promise.withResolvers<string>();
    const pending = Symbol();
    const next = pollDelay(read.promise, 2000);
    const failed = read.promise.catch(() => undefined);
    expect(await Promise.race([next, Promise.resolve(pending)])).toBe(pending);
    read.reject(new Error("The garden plan did not load"));
    await failed;
    expect(await next).toBe(2000);
  });
});
