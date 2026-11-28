import { expect, test } from "bun:test";
import {
  type ActRequest,
  agent,
  type Lodge,
  NotFound,
  person,
  rulesChange,
  WaitingKind,
} from "#app";
import { MemorySettings, MovingHandler } from "./act-fakes.ts";
import { CountingIds, FixedClock, MemoryStore } from "./fakes.ts";
import { raises, wired } from "./support.ts";

const OWN = "k-aaaaaa";
const OTHER = "k-bbbbbb";
const BUILDER = agent("builder", { id: "r-aaaaaa", task: OWN });
function setup(actor = BUILDER) {
  const store = new MemoryStore([], { people: new Set(["ada"]) });
  store.workItems.set(OWN, "Build the page");
  store.workItems.set(OTHER, "Write the guide");
  const clock = new FixedClock(),
    ids = new CountingIds();
  const go = new MovingHandler(() => store);
  const settings = new MemorySettings(store);
  const as = (who = actor): Lodge => wired(store, clock, ids, who);
  const handlers = { go, "rules-change": rulesChange(settings) };
  const ports = { handlers, settings, members: new Set(["ada"]) };
  return { store, go, settings, as, ports, ada: as(person("ada")) };
}
function request(over: Partial<ActRequest> = {}): ActRequest {
  return {
    project: "work",
    act: "go",
    person: "ada",
    task: OWN,
    words: "Go on with the review.",
    where: "chat",
    when: null,
    payload: { to: "review" },
    ...over,
  };
}

test("a_flagged_act_is_current_at_once_and_reversed_on_decline", async () => {
  const { go, as, ports, ada } = setup();
  const relayed = await as().relay(ports, request());
  expect(relayed).toEqual({ seq: 1, state: "flagged", problems: [] });
  expect(go.position).toBe("review");
  expect(go.applied).toEqual([BUILDER]);
  await ada.decline(1, "Not yet.", ports.handlers);
  expect(go.position).toBe("build");
  expect(go.reversed).toEqual([[person("ada"), "Not yet."]]);
  expect(await ada.held()).toEqual([]);
});
test("a_session_token_relays_nothing_on_another_task", async () => {
  const { store, go, as, ports } = setup();
  const before = store.rev;
  expect(await as().relay(ports, request({ task: OTHER }))).toEqual({
    seq: null,
    state: null,
    problems: [`this session may act only on its own task, not on ${OTHER}`],
  });
  expect(store.rev).toBe(before);
  expect(go.position).toBe("build");
});
test("a_session_token_relays_no_project_act", async () => {
  const { store, as, ports } = setup();
  const answer = await as().relay(
    ports,
    request({ act: "rules-change", task: null, payload: { rules: { go: "hold" } } }),
  );
  expect(answer.problems).toEqual([
    "a session token relays no act on the whole project; ask with a project token",
  ]);
  expect(store.rev).toBe(0);
});
test("a_relay_refuses_in_order_and_writes_nothing", async () => {
  const { store, as, ports } = setup(agent("coordinator"));
  const problems = async (over: Partial<ActRequest>) =>
    (await as().relay(ports, request(over))).problems;
  expect(await problems({ person: "bo" })).toEqual(["bo is not a member of project work"]);
  expect(await problems({ act: "send-back" })).toEqual(["nothing handles this act yet"]);
  expect(await problems({ payload: {} })).toEqual(["payload.to: a step name"]);
  expect(await problems({ task: null })).toEqual(["go names the task it acts on"]);
  expect(await problems({ task: "k-cccccc" })).toEqual(["no task named k-cccccc"]);
  expect(await problems({ words: " \n" })).toEqual(["words: her words are required"]);
  expect(await problems({ where: "" })).toEqual(["where: the place of her words is required"]);
  expect(
    await as(person("ada"))
      .relay(ports, request())
      .then((r) => r.problems),
  ).toEqual(["a person acts directly, not through relay"]);
  expect(store.rev).toBe(0);
});
test("a_second_apply_of_one_relayed_act_writes_nothing", async () => {
  const { store, go, as, ports, ada } = setup();
  const { seq } = await as().relay(ports, request());
  const again = await go.apply(
    "work",
    BUILDER,
    { to: "done" },
    {
      seq: seq as number,
      event: "act-applied",
      from: "open",
    },
  );
  expect(again).toBe("already");
  expect(go.position).toBe("review");
  await ada.approve(seq as number, ports.handlers);
  const rev = store.rev;
  await raises(ada.approve(seq as number, ports.handlers), NotFound, "nothing is held");
  await raises(ada.decline(seq as number, "no", ports.handlers), NotFound, "nothing is held");
  expect(store.rev).toBe(rev);
});
test("a_stored_at_once_for_workflow_change_still_holds", async () => {
  const { settings, as, ports, ada } = setup(agent("coordinator"));
  settings.rules = { "workflow-change": "at-once", "rules-change": "at-once" };
  const relayed = await as().relay(
    ports,
    request({ act: "rules-change", task: null, payload: { rules: { go: "hold" } } }),
  );
  expect(relayed).toEqual({ seq: 1, state: "open", problems: [] });
  expect(settings.writes).toEqual([]);
  expect((await ada.held()).map((h) => h.state)).toEqual(["open"]);
});
test("a_held_rules_change_applies_as_her_on_approve", async () => {
  const { settings, as, ports, ada } = setup(agent("coordinator"));
  const { seq } = await as().relay(
    ports,
    request({ act: "rules-change", task: null, payload: { rules: { go: "hold" } } }),
  );
  expect(await ada.approve(seq as number, ports.handlers)).toEqual({
    kind: "act",
    seq: 1,
    state: "approved",
  });
  expect(settings.writes).toEqual([[person("ada"), { go: "hold" }]]);
  expect(await ada.held()).toEqual([]);
});
test("a_rules_change_to_at_once_for_a_fixed_hold_kind_is_refused", async () => {
  const { as, ports } = setup(agent("coordinator"));
  const answer = await as().relay(
    ports,
    request({
      act: "rules-change",
      task: null,
      payload: { rules: { "workflow-change": "at-once" } },
    }),
  );
  expect(answer.problems).toEqual(["workflow-change is always held; it cannot be set at-once"]);
});
test("a_failed_at_once_apply_waits_on_no_one", async () => {
  const { store, go, as, ports, ada } = setup();
  go.failing = "the task moved meanwhile";
  expect(await as().relay(ports, request())).toEqual({
    seq: 1,
    state: "declined",
    problems: ["the task moved meanwhile"],
  });
  expect(store.reasons).toEqual([[1, "could not apply: the task moved meanwhile"]]);
  expect(await ada.held()).toEqual([]);
  expect(await ada.waitingFor("work", "ada")).toEqual([]);
});
test("a_flagged_row_stays_in_her_list", async () => {
  const { as, ports, ada } = setup();
  await as().relay(ports, request());
  const [item] = await ada.waitingFor("work", "ada");
  expect(item).toMatchObject({
    kind: WaitingKind.HELD,
    held: 1,
    state: "flagged",
    by: "agent builder",
    question: "go for ada: Go on with the review.",
    about: { id: OWN, title: "Build the page" },
  });
  const [held] = await ada.held();
  expect(held).toMatchObject({ kind: "act", by: "agent builder", person: "ada", state: "flagged" });
  expect(await ada.approve(1, ports.handlers)).toEqual({ kind: "act", seq: 1, state: "approved" });
  expect(await ada.waitingFor("work", "ada")).toEqual([]);
});
test("a_flagged_act_no_longer_reversible_is_not_reversed", async () => {
  const { go, as, ports, ada } = setup();
  await as().relay(ports, request());
  go.locked = "a later move rests on it; send it back instead";
  await raises(
    ada.decline(1, "Undo it.", ports.handlers),
    Error,
    "no longer reversible: a later move rests on it; send it back instead",
  );
  expect(go.position).toBe("review");
  expect((await ada.held()).map((h) => h.state)).toEqual(["flagged"]);
});
test("only_the_named_person_settles_an_act", async () => {
  const { as, ports } = setup();
  await as().relay(ports, request());
  await raises(as(person("bo")).approve(1, ports.handlers), Error, "only ada approves this");
  await raises(as().decline(1, "no", ports.handlers), Error, "only ada approves this");
});
