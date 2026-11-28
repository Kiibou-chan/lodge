import { expect, test } from "bun:test";
import { type AgentSession, Sessions } from "#runner";

const agent: AgentSession = {
  say: async () => {},
  replies: async function* () {},
  exited: new Promise(() => {}),
  reason: async () => null,
  stop: async () => {},
};
function live(session: string, folder: string) {
  return { session, task: "k-aaaaaa", folder, agent };
}

test("sessions_are_full_at_the_limit", () => {
  const sessions = new Sessions(2);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  expect(sessions.full).toBe(false);
  sessions.add(live("r-bbbbbb", "/srv/two"));
  expect(sessions.full).toBe(true);
  expect(() => sessions.add(live("r-cccccc", "/srv/three"))).toThrow();
  sessions.remove("r-aaaaaa");
  expect(sessions.full).toBe(false);
});
test("a_folder_is_busy_while_a_session_runs_in_it", () => {
  const sessions = new Sessions(2);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  expect(sessions.busy("/srv/one")).toBe(true);
  expect(sessions.busy("/srv/two")).toBe(false);
  expect(() => sessions.add(live("r-bbbbbb", "/srv/one"))).toThrow();
  sessions.remove("r-aaaaaa");
  expect(sessions.busy("/srv/one")).toBe(false);
});
test("a_session_is_added_once", () => {
  const sessions = new Sessions(2);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  expect(() => sessions.add(live("r-aaaaaa", "/srv/two"))).toThrow();
  expect(sessions.ids()).toEqual(["r-aaaaaa"]);
});
test("sessions_answer_their_ids_and_entries", () => {
  const sessions = new Sessions(3);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  sessions.add(live("r-bbbbbb", "/srv/two"));
  expect(sessions.ids()).toEqual(["r-aaaaaa", "r-bbbbbb"]);
  expect(sessions.get("r-bbbbbb")?.folder).toBe("/srv/two");
  expect(sessions.get("r-cccccc")).toBeUndefined();
  expect(sessions.get("constructor")).toBeUndefined();
  expect(sessions.all().map((s) => s.session)).toEqual(["r-aaaaaa", "r-bbbbbb"]);
});
test("a_say_is_delivered_only_above_the_last_position", () => {
  const sessions = new Sessions(2);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  expect(sessions.take("r-aaaaaa", 4, 1)).toBe("deliver");
  expect(sessions.take("r-aaaaaa", 4, 1)).toBe("again");
  expect(sessions.take("r-aaaaaa", 3, 1)).toBe("again");
  expect(sessions.take("r-aaaaaa", 0, 1)).toBe("again");
  expect(sessions.take("r-aaaaaa", 9, 1)).toBe("deliver");
});
test("a_say_for_a_session_not_live_or_ending_is_gone", () => {
  const sessions = new Sessions(2);
  expect(sessions.take("r-aaaaaa", 1, 1)).toBe("gone");
  sessions.add(live("r-aaaaaa", "/srv/one"));
  sessions.ending("r-aaaaaa");
  expect(sessions.take("r-aaaaaa", 1, 1)).toBe("gone");
});
test("a_first_say_at_position_zero_is_delivered", () => {
  const sessions = new Sessions(2);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  expect(sessions.take("r-aaaaaa", 0, 1)).toBe("deliver");
});
test("at_most_eight_says_and_four_mib_wait_for_their_turn", () => {
  const sessions = new Sessions(2);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  for (let upTo = 1; upTo <= 8; upTo++) expect(sessions.take("r-aaaaaa", upTo, 1)).toBe("deliver");
  expect(sessions.take("r-aaaaaa", 9, 1)).toBe("over");
  // The first reply answers the brief, each later one a say.
  sessions.replied("r-aaaaaa");
  expect(sessions.take("r-aaaaaa", 9, 1)).toBe("over");
  sessions.replied("r-aaaaaa");
  expect(sessions.take("r-aaaaaa", 9, 1)).toBe("deliver");
  sessions.add(live("r-bbbbbb", "/srv/two"));
  expect(sessions.take("r-bbbbbb", 1, 3 * 1024 * 1024)).toBe("deliver");
  expect(sessions.take("r-bbbbbb", 2, 1024 * 1024 + 1)).toBe("over");
  expect(sessions.take("r-bbbbbb", 2, 1024 * 1024)).toBe("deliver");
});
test("no_say_past_one_over_the_bound_is_delivered_until_that_one_comes_again", () => {
  const sessions = new Sessions(2);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  for (let upTo = 1; upTo <= 8; upTo++) sessions.take("r-aaaaaa", upTo, 1);
  expect(sessions.take("r-aaaaaa", 9, 1)).toBe("over");
  for (let reply = 0; reply < 3; reply++) sessions.replied("r-aaaaaa");
  expect(sessions.take("r-aaaaaa", 10, 1)).toBe("over");
  expect(sessions.take("r-aaaaaa", 8, 1)).toBe("again");
  expect(sessions.take("r-aaaaaa", 9, 1)).toBe("deliver");
  expect(sessions.take("r-aaaaaa", 10, 1)).toBe("deliver");
});
test("a_held_slot_counts_toward_the_limit_until_released", () => {
  const sessions = new Sessions(1);
  const release = sessions.hold();
  expect(sessions.full).toBe(true);
  release();
  release();
  expect(sessions.full).toBe(false);
});
