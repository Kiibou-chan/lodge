import { expect, test } from "bun:test";
import { answers, RETRY_AFTER, run, say } from "./cloud-says-world.ts";
import { settle } from "./daemon-world.ts";

const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
function sessionId(n: number): string {
  let id = "";
  for (let i = 0; i < 6; i++) id = ALPHABET[(n >> (5 * i)) & 31] + id;
  return `r-${id}`;
}
const texts = (calls: readonly { text: string }[]) => calls.map((c) => c.text.split("\n")[1]);

test("a_say_declined_behind_an_earlier_decline_is_kept_and_nothing_past_it_is_relayed", async () => {
  const { server, calls, timers } = await run();
  server.send(say(1));
  await settle();
  calls[0]?.answer(false);
  await settle();
  timers.advance(RETRY_AFTER);
  await settle();
  calls[1]?.answer(false);
  await settle();
  for (let upTo = 1; upTo <= 9; upTo++) server.send(say(upTo));
  await settle();
  calls[2]?.answer(true);
  await settle();
  server.send(say(10));
  await settle();
  for (let i = 3; i < calls.length; i++) {
    calls[i]?.answer(true);
    await settle();
  }
  server.send(say(9));
  server.send(say(10));
  await settle();
  for (let i = 10; i < calls.length; i++) {
    calls[i]?.answer(true);
    await settle();
  }
  expect(texts(calls.slice(2))).toEqual(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `Message ${n}.`),
  );
  const relayed = answers(server.got)
    .filter((a) => (a as { type: string }).type === "relayed")
    .map((a) => (a as { upTo: number }).upTo);
  expect(relayed).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
test("says_for_four_hundred_sessions_run_no_more_follow_ups_than_the_runner's_bound", async () => {
  const { server, calls } = await run();
  for (let n = 0; n < 400; n++) server.send(say(1, "Message 1.", sessionId(n)));
  await settle();
  expect(calls).toHaveLength(2);
  expect(
    answers(server.got).filter((a) => (a as { type: string }).type === "declined"),
  ).toHaveLength(398);
  calls[0]?.answer(true);
  await settle();
  server.send(say(1, "Message 1.", sessionId(399)));
  await settle();
  expect(calls).toHaveLength(3);
});
test("a_failed_follow_up_is_tried_once_more_after_its_back_off_and_relayed_when_it_goes", async () => {
  const { server, calls, timers } = await run();
  server.send(say(3));
  await settle();
  calls[0]?.answer(false);
  await settle();
  timers.advance(RETRY_AFTER - 1);
  await settle();
  expect(calls).toHaveLength(1);
  timers.advance(1);
  await settle();
  expect(texts(calls)).toEqual(["Message 3.", "Message 3."]);
  calls[1]?.answer(true);
  await settle();
  expect(answers(server.got)).toEqual([{ type: "relayed", session: "r-aaaaaa", upTo: 3 }]);
});
test("stopping_the_runner_during_a_back_off_ends_it_without_a_retry_or_an_answer", async () => {
  const { server, calls, runner, timers } = await run();
  server.send(say(3));
  await settle();
  calls[0]?.answer(false);
  await settle();
  await runner.stopAll();
  timers.advance(RETRY_AFTER);
  await settle();
  expect(calls).toHaveLength(1);
  expect(answers(server.got)).toEqual([]);
});
test("the_session_forgotten_at_the_cap_is_the_one_used_least_recently", async () => {
  const { server, calls } = await run();
  const deliver = async (session: string): Promise<void> => {
    server.send(say(3, "Message 3.", session));
    await settle();
    calls.at(-1)?.answer(true);
    await settle();
  };
  for (let n = 0; n < 256; n++) await deliver(sessionId(n));
  server.send(say(3, "Message 3.", sessionId(0)));
  await settle();
  await deliver(sessionId(256));
  const before = calls.length;
  server.send(say(3, "Message 3.", sessionId(0)));
  await settle();
  expect(calls).toHaveLength(before);
  expect(answers(server.got).at(-1)).toEqual({ type: "relayed", session: sessionId(0), upTo: 3 });
});
