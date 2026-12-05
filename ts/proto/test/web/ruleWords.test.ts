import { expect, test } from "bun:test";
import { citedRules, ruleTexts } from "../../web/screens/talk/ruleWords.ts";

const RULES = `# Made-up rules

## Before the plan

0. This part only settles the plan.

## Rules

What is the author's:

1. Whether something belongs to the garden is theirs.
2. What a visitor would notice is theirs.
Anything else is not.

4a. An assumption never narrows what a record promises.
It is asked instead.

What goes on the list:

5. A question is one sentence.
`;

test("each numbered rule of the rules section has its own words", () => {
  const texts = ruleTexts(RULES);
  expect([...texts.keys()]).toEqual(["1", "2", "4a", "5"]);
  expect(texts.get("2")).toBe("What a visitor would notice is theirs. Anything else is not.");
  expect(texts.get("4a")).toBe(
    "An assumption never narrows what a record promises. It is asked instead.",
  );
});

test("rules a finding cites by number are found once each, in order", () => {
  expect(citedRules("“Beds” breaks rule 2 and, with rule 4a, rule 2 again.")).toEqual(["2", "4a"]);
  expect(citedRules("Under rules 1 to 4a nothing is asked.")).toEqual(["1", "4a"]);
  expect(citedRules("Nothing here cites a rule.")).toEqual([]);
});
