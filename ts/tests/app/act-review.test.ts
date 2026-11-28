import { expect, test } from "bun:test";
import { type ActRequest, agent, Conflict, LodgeError, person, setRules } from "#app";
import { actRequest, actSetup, BUILDER } from "./act-fakes.ts";
import { raises } from "./support.ts";

const RULES_CHANGE = {
  act: "rules-change",
  task: null,
  payload: { rules: { go: "hold" } },
} as const;

test("a_held_act_names_the_session_or_token_that_relayed_it", async () => {
  const { as, ports, ada } = actSetup();
  await as().relay(ports, actRequest());
  await as(agent("coordinator")).relay({ ...ports, token: "t-cccccc" }, actRequest());
  expect((await ada.held()).map((h) => h.by)).toEqual([
    "agent builder (session r-aaaaaa)",
    "agent coordinator (token t-cccccc)",
  ]);
});
test("an_agent_settling_never_counts_as_a_person_named_agent", async () => {
  const { go, as, ports } = actSetup(agent(), ["agent"]);
  go.failing = "the task moved meanwhile";
  await as().relay(ports, actRequest({ person: "agent" }));
  const [count] = await as().heldCounts();
  expect(count).toMatchObject({ act: "go", waiting: 0, settled: 0 });
});
test("her_decline_of_a_held_act_counts_as_settled", async () => {
  const { settings, as, ports, ada } = actSetup();
  settings.rules = { go: "hold" };
  const { seq } = await as().relay(ports, actRequest());
  await ada.decline(seq as number, "Not now.", ports.handlers);
  const [count] = await ada.heldCounts();
  expect(count).toMatchObject({ act: "go", waiting: 0, settled: 1 });
});
test("a_held_act_whose_check_now_refuses_is_not_applied", async () => {
  const { settings, go, as, ports, ada } = actSetup();
  settings.rules = { go: "hold" };
  const { seq } = await as().relay(ports, actRequest());
  go.refusing = "the task left build meanwhile";
  await raises(
    ada.approve(seq as number, ports.handlers),
    LodgeError,
    "the task left build meanwhile; nothing was written",
  );
  expect(go.position).toBe("build");
  expect((await ada.held()).map((h) => h.state)).toEqual(["open"]);
});
test("a_rule_that_is_not_at_once_holds", async () => {
  const { settings, go, as, ports } = actSetup();
  settings.rules = { go: "sometimes" } as never;
  expect((await as().relay(ports, actRequest())).state).toBe("open");
  expect(go.position).toBe("build");
});
test("an_apply_that_crashes_leaves_the_act_held_and_unapplied", async () => {
  const { go, as, ports, ada } = actSetup();
  go.crashing = "the disk is full";
  await raises(as().relay(ports, actRequest()), Error, "the disk is full");
  expect(go.position).toBe("build");
  const [item] = await ada.waitingFor("work", "ada");
  expect(item).toMatchObject({
    state: "open",
    question: "go for ada, held and not applied until ada approves: Go on with the review.",
  });
});
test("a_refusal_after_the_write_answers_the_state_the_row_is_in", async () => {
  const { go, as, ports, ada } = actSetup();
  go.failingAfter = "after the write";
  expect(await as().relay(ports, actRequest())).toEqual({
    seq: 1,
    state: "flagged",
    problems: [],
  });
  expect((await ada.held()).map((h) => h.state)).toEqual(["flagged"]);
});
test("a_rules_change_payload_with_more_than_rules_is_refused", async () => {
  const { as, ports, ada } = actSetup(agent("coordinator"));
  const answer = await as().relay(
    ports,
    actRequest({
      ...RULES_CHANGE,
      payload: { rules: { go: "hold" }, also: { "workflow-change": "at-once" } },
    }),
  );
  expect(answer.problems).toEqual(["payload: only rules is read, not also"]);
  expect(await ada.held()).toEqual([]);
});
test("her_list_says_a_flagged_act_is_done_and_offers_reverse_only_while_it_can_be", async () => {
  const { go, as, ports, ada } = actSetup();
  await as().relay(ports, actRequest());
  const reading = ada.acting(ports.handlers);
  const [item] = await reading.waitingFor("work", "ada");
  expect(item).toMatchObject({
    question: "go for ada, done and not yet confirmed: Go on with the review.",
  });
  expect(item?.answers.map((a) => a.operation)).toEqual(["approve", "decline"]);
  go.locked = "a later move rests on it";
  const [locked] = await reading.waitingFor("work", "ada");
  expect(locked?.answers.map((a) => a.operation)).toEqual(["approve"]);
  const [unhandled] = await ada.waitingFor("work", "ada");
  expect(unhandled?.answers.map((a) => a.operation)).toEqual(["approve"]);
});
test("a_rules_write_over_rules_that_moved_meanwhile_conflicts", async () => {
  const { settings, as, ports, ada } = actSetup(agent("coordinator"));
  settings.rules = { go: "hold" };
  settings.stale = {};
  await raises(
    setRules(settings, "work", person("ada"), { "send-back": "hold" }),
    Conflict,
    "the act rules changed meanwhile",
  );
  const { seq } = await as().relay(
    ports,
    actRequest({ ...RULES_CHANGE, payload: { rules: { reopen: "hold" } } }),
  );
  settings.stale = {};
  await raises(ada.approve(seq as number, ports.handlers), Conflict, "changed meanwhile");
  expect(settings.rules).toEqual({ go: "hold" });
  expect((await ada.held()).map((h) => h.state)).toEqual(["open"]);
});
test("rules_set_twice_keeps_both_and_refuses_an_agent", async () => {
  const { settings } = actSetup();
  await setRules(settings, "work", person("ada"), { go: "hold" });
  await setRules(settings, "work", person("ada"), { "send-back": "hold" });
  expect(settings.rules).toEqual({ go: "hold", "send-back": "hold" });
  await raises(
    setRules(settings, "work", BUILDER, { reopen: "hold" }),
    LodgeError,
    "only a person sets the act rules directly",
  );
});
test("every_task_act_names_its_task_and_the_caller_never_names_the_author", async () => {
  const { as, ports, ada } = actSetup();
  for (const act of ["reopen", "send-back"] as const)
    expect((await as().relay(ports, actRequest({ act, task: null }))).problems).toEqual([
      `${act} names the task it acts on`,
    ]);
  await as().relay(ports, { ...actRequest(), by: "ada" } as ActRequest);
  expect((await ada.held()).map((h) => h.by)).toEqual(["agent builder (session r-aaaaaa)"]);
});
