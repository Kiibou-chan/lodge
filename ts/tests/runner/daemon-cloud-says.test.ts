import { expect, test } from "bun:test";
import { CLOUD_ARGUMENT_LIMIT } from "#core";
import { followUpLine } from "#runner";
import { answers, CLOUD, CLOUD_CONFIG, RETRY_AFTER, run, say } from "./cloud-says-world.ts";
import { CONFIG, connect, settle, world } from "./daemon-world.ts";

test("a_cloud_say_goes_as_a_follow_up_from_an_empty_folder_of_the_runner_and_is_answered_relayed", async () => {
  const { server, calls } = await run();
  server.send(say(3, "-Please keep it short."));
  await settle();
  expect(calls).toHaveLength(1);
  const [first] = calls;
  expect(first?.cloud).toBe(CLOUD);
  expect(first?.text).toBe(`${followUpLine("r-aaaaaa")}\n-Please keep it short.`);
  expect(first?.call.folder).toBe("/home/example/.local/state/lodge/follow-up");
  expect(first?.call.executable).toEqual(["/opt/example/claude"]);
  expect(first?.call.env["LODGE_SESSION"]).toBeUndefined();
  expect(first?.call.env["LODGE_TOKEN"]).toBeUndefined();
  expect(answers(server.got)).toEqual([]);
  first?.answer(true);
  await settle();
  expect(answers(server.got)).toEqual([{ type: "relayed", session: "r-aaaaaa", upTo: 3 }]);
});
test("says_for_one_cloud_session_go_one_at_a_time_in_order", async () => {
  const { server, calls } = await run();
  server.send(say(3));
  server.send(say(5));
  await settle();
  expect(calls.map((c) => c.text.split("\n")[1])).toEqual(["Message 3."]);
  calls[0]?.answer(true);
  await settle();
  expect(calls.map((c) => c.text.split("\n")[1])).toEqual(["Message 3.", "Message 5."]);
  calls[1]?.answer(true);
  await settle();
  expect(answers(server.got)).toEqual([
    { type: "relayed", session: "r-aaaaaa", upTo: 3 },
    { type: "relayed", session: "r-aaaaaa", upTo: 5 },
  ]);
});
test("a_follow_up_failed_twice_is_declined_and_nothing_past_it_is_sent_until_it_goes", async () => {
  const { server, calls, timers } = await run();
  server.send(say(3));
  server.send(say(5));
  await settle();
  calls[0]?.answer(false);
  await settle();
  timers.advance(RETRY_AFTER);
  await settle();
  calls[1]?.answer(false);
  await settle();
  expect(calls).toHaveLength(2);
  expect(answers(server.got)).toEqual([
    { type: "declined", session: "r-aaaaaa", upTo: 3 },
    { type: "declined", session: "r-aaaaaa", upTo: 5 },
  ]);
  server.send(say(3));
  await settle();
  calls[2]?.answer(true);
  await settle();
  expect(calls.map((c) => c.text.split("\n")[1])).toEqual([
    "Message 3.",
    "Message 3.",
    "Message 3.",
  ]);
  expect(answers(server.got).at(-1)).toEqual({ type: "relayed", session: "r-aaaaaa", upTo: 3 });
});
test("a_say_at_or_below_the_last_delivered_position_is_answered_relayed_and_not_sent", async () => {
  const { server, calls } = await run();
  server.send(say(3));
  await settle();
  calls[0]?.answer(true);
  await settle();
  server.send(say(3));
  server.send(say(2));
  await settle();
  expect(calls).toHaveLength(1);
  expect(answers(server.got)).toEqual([
    { type: "relayed", session: "r-aaaaaa", upTo: 3 },
    { type: "relayed", session: "r-aaaaaa", upTo: 3 },
    { type: "relayed", session: "r-aaaaaa", upTo: 3 },
  ]);
});
test("more_than_eight_waiting_says_are_declined", async () => {
  const { server, calls } = await run();
  for (let upTo = 1; upTo <= 9; upTo++) server.send(say(upTo));
  await settle();
  expect(calls).toHaveLength(1);
  expect(answers(server.got)).toEqual([{ type: "declined", session: "r-aaaaaa", upTo: 9 }]);
});
test("a_cloud_say_on_a_runner_without_cloud_is_declined", async () => {
  const { server, calls, logged } = await run(CONFIG);
  server.send(say(3));
  await settle();
  expect(calls).toEqual([]);
  expect(answers(server.got)).toEqual([{ type: "declined", session: "r-aaaaaa", upTo: 3 }]);
  expect(logged).toContain("say for r-aaaaaa declined: cloud is off here");
});
test("a_text_over_the_argument_limit_goes_as_lodge's_sentence_naming_its_size", async () => {
  const { server, calls } = await run();
  server.send(say(3, "€".repeat(CLOUD_ARGUMENT_LIMIT / 3)));
  await settle();
  expect(calls[0]?.text).toBe(
    `${followUpLine("r-aaaaaa")}\nlodge left out a message of ${CLOUD_ARGUMENT_LIMIT} bytes, since a message sent to a cloud session holds at most 120 KiB.`,
  );
});
test("a_follow_up_that_throws_is_declined_and_its_error_logged_by_name", async () => {
  const w = world({
    config: CLOUD_CONFIG,
    cloud: {
      start: async () => ({ kind: "started", cloud: CLOUD }),
      followUp: async () => {
        throw new TypeError("a secret text");
      },
    },
  });
  const server = connect(w.runner);
  await server.handshake();
  server.send(say(3));
  await settle();
  w.timers.advance(RETRY_AFTER);
  await settle();
  expect(answers(server.got)).toEqual([{ type: "declined", session: "r-aaaaaa", upTo: 3 }]);
  expect(
    w.logged.filter((line) => line === "follow-up to r-aaaaaa failed: TypeError"),
  ).toHaveLength(2);
  expect(w.logged.join("\n")).not.toContain("a secret text");
});
test("stopping_the_runner_aborts_a_follow_up_waits_for_it_and_sends_no_answer", async () => {
  const { server, calls, runner } = await run();
  server.send(say(3));
  server.send(say(5));
  await settle();
  let stopped = false;
  void runner.stopAll().then(() => {
    stopped = true;
  });
  await settle();
  expect(calls[0]?.call.signal.aborted).toBe(true);
  expect(stopped).toBe(false);
  calls[0]?.answer(false);
  await settle();
  expect(stopped).toBe(true);
  expect(calls).toHaveLength(1);
  server.send(say(7));
  await settle();
  expect(calls).toHaveLength(1);
  expect(answers(server.got)).toEqual([]);
});
