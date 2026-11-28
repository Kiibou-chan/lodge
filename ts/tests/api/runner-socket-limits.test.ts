import { expect, test } from "bun:test";
import { proof } from "#core";
import { flush, KNOWN, NONCE, UNKNOWN, world } from "./socket-world.ts";

test("the_unknown_machine_challenge_is_the_same_after_a_restart", async () => {
  const w = world();
  const before = await w.connect(UNKNOWN);
  const known = await w.connect(KNOWN);
  w.restart();
  const after = await w.connect(UNKNOWN);
  expect(after.received).toEqual(before.received);
  expect((await w.connect(KNOWN)).received).toEqual(known.received);
  expect(before.received).toEqual([
    { type: "challenge", proof: proof("07".repeat(32), UNKNOWN + NONCE) },
  ]);
  expect(w.kept.secret).toBe("07".repeat(32));
  expect(w.draws).toEqual([32]);
});

test("a_second_link_that_replaces_a_live_one_writes_the_note_on_the_machine", async () => {
  const w = world();
  const first = await w.connect(KNOWN);
  first.hello();
  await flush();
  expect(w.notes).toEqual([]);
  const second = await w.connect(KNOWN);
  second.hello();
  await flush();
  expect(w.notes).toEqual([KNOWN]);
  expect(w.log).toEqual([]);
});

test("links_that_have_not_said_hello_are_capped_at_32", async () => {
  const w = world();
  const waiting = [];
  for (let i = 0; i < 32; i++) waiting.push(await w.connect(UNKNOWN, `${i}`.padStart(43, "A")));
  expect(waiting.every((r) => r.pair.closed === null)).toBe(true);
  const over = await w.connect(KNOWN);
  expect(over.pair.closed).toEqual({ code: 1013, reason: "the server is busy; try again later" });
  expect(over.received).toEqual([]);
  waiting[0]?.pair.b.close(1000, "");
  const known = await w.connect(KNOWN);
  expect(known.pair.closed).toBeNull();
  known.hello();
  await flush();
  expect(w.hub.attached.length).toBe(1);
  expect((await w.connect(KNOWN)).pair.closed).toBeNull();
});

test("a_failed_read_of_the_secret_closes_that_link_and_the_next_link_reads_it_again", async () => {
  const w = world();
  w.kept.fail = true;
  const first = await w.connect(UNKNOWN);
  expect(first.pair.closed).toEqual({ code: 1011, reason: "the server failed; reconnect" });
  const second = await w.connect(UNKNOWN);
  expect(second.received).toEqual([
    { type: "challenge", proof: proof("07".repeat(32), UNKNOWN + NONCE) },
  ]);
});
