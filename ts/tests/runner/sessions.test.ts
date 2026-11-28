import { expect, test } from "bun:test";
import { type AgentSession, Sessions } from "#runner";

const agent: AgentSession = {
  say: async () => {},
  replies: async function* () {},
  exited: new Promise(() => {}),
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
  expect(sessions.deliver("r-aaaaaa", 4)).toBe(true);
  expect(sessions.deliver("r-aaaaaa", 4)).toBe(false);
  expect(sessions.deliver("r-aaaaaa", 3)).toBe(false);
  expect(sessions.deliver("r-aaaaaa", 0)).toBe(false);
  expect(sessions.deliver("r-aaaaaa", 9)).toBe(true);
});
test("a_say_for_a_session_not_live_is_not_delivered", () => {
  const sessions = new Sessions(2);
  expect(sessions.deliver("r-aaaaaa", 1)).toBe(false);
});
test("a_first_say_at_position_zero_is_delivered", () => {
  const sessions = new Sessions(2);
  sessions.add(live("r-aaaaaa", "/srv/one"));
  expect(sessions.deliver("r-aaaaaa", 0)).toBe(true);
});
