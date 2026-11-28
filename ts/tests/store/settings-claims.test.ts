import { expect, test } from "bun:test";
import { LodgeError, NotFound, person } from "#app";
import type { ClaimCheck } from "#core";
import { adopted, created } from "./workflow-support.ts";

const AUTHOR = person("author");
function check(task: string, settings: number): Omit<ClaimCheck, "seq"> {
  return {
    task,
    step: "build",
    entry: 1,
    item: "committed",
    kind: "commit",
    outcome: "confirmed",
    reason: "on the branch",
    settings,
    withdrawn: false,
    at: "",
  };
}
const GOOD = { repository: "/srv/a", remote: "origin", base: "main", silentAfter: 30 };

test("a_recorded_claim_answers_its_seq_and_refuses_an_unknown_task_or_version", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const first = await context.claims.record("storage", AUTHOR, check("k-task00", 0));
  expect(first).toMatchObject({ task: "k-task00", withdrawn: false });
  const [stored] = await context.claims.of("storage", "k-task00");
  expect(first.seq).toBe(stored?.seq ?? -1);
  await expect(context.claims.record("storage", AUTHOR, check("k-nothing", 0))).rejects.toThrow(
    NotFound,
  );
  await expect(
    context.claims.record("storage", AUTHOR, check("k-task00", 424_242)),
  ).rejects.toThrow("no settings version 424242");
  await context.settings.set("storage", AUTHOR, GOOD, null, null);
  const version = (await context.settings.of("storage")).seq;
  expect(
    (await context.claims.record("storage", AUTHOR, check("k-task00", version))).settings,
  ).toBe(version);
});
test.each([
  [{ repository: "../../etc" }, "absolute path"],
  [{ repository: "/srv/a\nb" }, "control characters"],
  [{ remote: "--upload-pack=x" }, "remote"],
  [{ remote: "" }, "remote"],
  [{ remote: "or\nigin" }, "remote"],
  [{ base: "-x" }, "base"],
  [{ base: "" }, "base"],
  [{ base: "ma\nin" }, "base"],
  [{ silentAfter: -5 }, "1 to 1440"],
  [{ silentAfter: 0 }, "1 to 1440"],
  [{ silentAfter: 1441 }, "1 to 1440"],
  [{ silentAfter: 2.5 }, "1 to 1440"],
])("settings_refuse_%o", async (change, message) => {
  const context = await adopted();
  await expect(
    context.settings.set("storage", AUTHOR, { ...GOOD, ...change }, null, null),
  ).rejects.toThrow(LodgeError);
  await expect(
    context.settings.set("storage", AUTHOR, { ...GOOD, ...change }, null, null),
  ).rejects.toThrow(message);
  expect((await context.settings.of("storage")).seq).toBe(0);
});
test("settings_accept_no_repository_and_the_bounds", async () => {
  const context = await adopted();
  for (const silentAfter of [1, 1440])
    await context.settings.set(
      "storage",
      AUTHOR,
      { ...GOOD, repository: null, silentAfter },
      null,
      null,
    );
  expect((await context.settings.of("storage")).silentAfter).toBe(1440);
});
test("set_acts_writes_only_from_the_rules_it_read", async () => {
  const context = await adopted();
  await context.settings.setActs("storage", AUTHOR, {}, { go: "hold" }, null);
  await expect(
    context.settings.setActs("storage", AUTHOR, {}, { reopen: "hold" }, null),
  ).rejects.toThrow("the act rules changed meanwhile; nothing was written");
  expect(await context.settings.acts("storage")).toEqual({ go: "hold" });
  const read = { "send-back": "hold", go: "hold" } as const;
  await context.settings.setActs("storage", AUTHOR, { go: "hold" }, read, null);
  expect(
    await context.settings.setActs(
      "storage",
      AUTHOR,
      { go: "hold", "send-back": "hold" },
      {},
      null,
    ),
  ).toEqual({});
});
