import { expect, test } from "bun:test";
import { PERSON_NAME, reservedPersonProblem } from "#core";

test.each(["server", "lodge"])("a_name_lodge_writes_as_itself_is_reserved %p", (name) => {
  expect(PERSON_NAME.pattern.test(name)).toBe(true);
  expect(reservedPersonProblem(name)).toBe(
    `${name} is the name lodge writes its own acts under, so it cannot name a person`,
  );
});
test("the_actor_text_of_an_agent_with_no_role_is_reserved", () => {
  expect(reservedPersonProblem("agent")).toBe(
    "agent is the name of an agent with no role, so it cannot name a person",
  );
});
test.each(["ada", "servers", "lodge-1", "agents"])("any_other_name_is_free %p", (name) => {
  expect(reservedPersonProblem(name)).toBeNull();
});
