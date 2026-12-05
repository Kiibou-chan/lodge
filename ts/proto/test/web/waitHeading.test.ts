import { expect, test } from "bun:test";
import { waitHeading } from "../../web/screens/planpage/words.ts";

test("the box where a proposal waits is headed for what is proposed", () => {
  expect(waitHeading("contract")).toBe("The contract waits for your approval");
  expect(waitHeading("plan")).toBe("The plan waits for your approval");
  expect(waitHeading("shape")).toBe("The shape of the code waits for your approval");
});
