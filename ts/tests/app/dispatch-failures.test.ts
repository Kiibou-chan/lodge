import { expect, test } from "bun:test";
import { CLOUD_ARGUMENT_LIMIT } from "#core";
import {
  ADA,
  AS_SESSION,
  CHILD,
  type DispatchWorld,
  dispatchWorld,
  request,
  SESSION,
} from "./dispatch-world.ts";

const launched = (w: DispatchWorld) =>
  w.runs.changes.flatMap((c) =>
    c.change.change === "started" && c.change.id !== SESSION ? [c.change.id] : [],
  );
test("a_cloud_start_whose_token_revoke_fails_ends_its_run", async () => {
  const w = await dispatchWorld();
  w.failRevokes();
  await expect(w.dispatch.launch(ADA, request(CHILD, "cloud"))).rejects.toThrow(
    "the token store is gone",
  );
  const [session] = launched(w);
  expect(session && w.runs.hasEnded(session)).toBe(true);
  expect(w.hub.starts).toHaveLength(0);
});
test("when_ending_a_failed_start_fails_too_the_first_error_is_thrown", async () => {
  const w = await dispatchWorld();
  w.failWrites();
  w.runs.change = async () => {
    throw new Error("the runs store is gone");
  };
  await expect(w.dispatch.launch(ADA, request(CHILD, "claude-code"))).rejects.toThrow(
    "the store is gone",
  );
});
test("a_session_whose_started_item_fails_to_write_is_stopped_and_ended", async () => {
  const w = await dispatchWorld();
  w.items.flag = async () => {
    throw new Error("the items store is gone");
  };
  await expect(w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null))).rejects.toThrow(
    "the items store is gone",
  );
  const [session] = launched(w);
  expect(session && w.runs.hasEnded(session)).toBe(true);
  expect(w.hub.stops).toEqual([["m-laptop", session ?? ""]]);
});
test("a_launch_naming_a_subject_that_would_be_held_is_refused_with_nothing_written", async () => {
  const w = await dispatchWorld();
  const answer = await w.dispatch.launch(AS_SESSION, {
    ...request(CHILD, "cloud", null),
    subject: "a-art000",
  });
  expect(answer.kind).toBe("refused");
  expect(w.items.items).toHaveLength(0);
});
test("a_cloud_brief_over_the_cloud_argument_limit_is_refused_before_any_run", async () => {
  const w = await dispatchWorld();
  w.setBrief("x".repeat(CLOUD_ARGUMENT_LIMIT));
  const answer = await w.dispatch.launch(ADA, request(CHILD, "cloud"));
  expect(answer.kind).toBe("refused");
  expect(launched(w)).toEqual([]);
  expect((await w.dispatch.launch(ADA, request(CHILD, "claude-code"))).kind).toBe("started");
});
