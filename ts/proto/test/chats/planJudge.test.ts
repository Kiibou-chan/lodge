import { expect, test } from "bun:test";
import { planJudge } from "../../server/chats/planJudge.ts";

const step = (id: string, name: string) => ({
  id,
  name,
  text: `${name}.`,
  shows: `${name} is seen.`,
  sub: false,
  records: [],
  needs: [],
  lines: [],
  fresh: true,
});
const plan = {
  project: "garden",
  part: { name: "Seed shelf", text: "Sort seeds.", sub: false },
  contract: ["Seeds are sorted."],
  records: [],
  steps: [step("s1", "Sort seeds"), step("s2", "Label seeds")],
};
const answering = (key: string) =>
  planJudge(async () => `{"findings":[{"${key}":"S2","finding":"It waits for nothing."}]}`);

test("a finding keyed piece lands on that piece", async () => {
  expect(await answering("piece")(plan)).toEqual([{ step: "s2", text: "It waits for nothing." }]);
});

test("a finding keyed step, as an older answer gives it, lands on that step", async () => {
  expect(await answering("step")(plan)).toEqual([{ step: "s2", text: "It waits for nothing." }]);
});
