import { expect, test } from "bun:test";
import { backoff } from "#runner";
import { FakeTimers } from "./fake-timers.ts";

function delays(count: number, reset = -1): number[] {
  const timers = new FakeTimers();
  const retry = backoff(timers);
  const seen: number[] = [];
  for (let i = 0; i < count; i++) {
    if (i === reset) retry.reset();
    let ran = false;
    retry.after(() => {
      ran = true;
    });
    let waited = 0;
    while (!ran) {
      timers.advance(1000);
      waited += 1000;
    }
    seen.push(waited);
  }
  return seen;
}

test("reconnects_wait_one_second_doubling_to_sixty", () => {
  expect(delays(9)).toEqual([1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000]);
});
test("a_reset_starts_again_at_one_second", () => {
  expect(delays(5, 3)).toEqual([1000, 2000, 4000, 1000, 2000]);
});
test("a_scheduled_reconnect_can_be_cancelled", () => {
  const timers = new FakeTimers();
  let ran = false;
  const cancel = backoff(timers).after(() => {
    ran = true;
  });
  cancel();
  timers.advance(120_000);
  expect(ran).toBe(false);
});
