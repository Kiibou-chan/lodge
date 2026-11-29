import { expect, test } from "bun:test";
import { type ActHistory, briefStepsText, briefText, taskBrief } from "#app";
import { stepsWorld } from "./brief-steps-world.ts";
import { ADA, CHILD, PLAN } from "./brief-world.ts";
import { at } from "./step-world.ts";

const check = {
  seq: 20,
  task: PLAN,
  step: "build",
  entry: 1,
  item: "committed",
  kind: "commit",
  outcome: "confirmed",
  reason: "commit found",
  settings: 2,
  withdrawn: false,
  at: "2026-10-29T09:30:00+01:00",
} as const;
const move = (seq: number) => ({
  seq,
  task: PLAN,
  from: "build",
  to: "review",
  entry: 1,
  basis: "go" as const,
  by: "agent builder",
  reason: "Review it.\n## Forged",
  skipped: [],
  relayed: 7,
  claims: [],
  rests: [],
  reverses: null,
  at: "2026-10-29T09:30:00+01:00",
});

test("checklists_keep_only_this_entrys_reports_and_latest_matching_checks", async () => {
  const { ports, checks, step } = await stepsWorld();
  checks.push(
    { ...check, seq: 22, outcome: "unknown", reason: "runner needed" },
    check,
    { ...check, seq: 30, entry: 2 },
    { ...check, seq: 31, kind: "pushed" },
  );
  const brief = await taskBrief(ports, "work", ADA, PLAN);
  expect(brief.workflow?.checklist[0]?.check?.seq).toBe(22);
  expect(briefText(brief)).toContain("checked: unknown · settings 2\n    reason | runner needed");
  expect(briefText(brief)).toContain("item | read it\n  reported: none\n  checked: not checkable");
  checks.push({ ...check, seq: 40, withdrawn: true });
  expect(briefText(await taskBrief(ports, "work", ADA, PLAN))).toContain(
    "checked: unknown (withdrawn)",
  );
  step.positions.set(PLAN, { ...at(PLAN, "build", 2), kind: "plan" });
  const next = await taskBrief(ports, "work", ADA, PLAN);
  expect(next.workflow?.checklist[0]?.reported).toEqual([]);
  expect(next.workflow?.checklist[0]?.check?.seq).toBe(30);
});

test("moves_show_the_last_five_effective_bases_actors_reasons_and_reversals", async () => {
  const { ports, moves, checks } = await stepsWorld();
  const acts: ActHistory[] = [
    {
      seq: 7,
      act: "go",
      person: "ada",
      state: "flagged",
      held: "T1",
      applied: "T2",
      settled: null,
    },
  ];
  ports.store.actHistory = async () => acts;
  moves.push(...Array.from({ length: 6 }, (_, i) => move(i + 1)));
  let brief = await taskBrief(ports, "work", ADA, PLAN);
  expect(brief.workflow?.moves.map((m) => m.seq)).toEqual([2, 3, 4, 5, 6]);
  expect(briefText(brief)).toContain(
    "basis reported\n  actor | agent builder, for ada (unconfirmed)",
  );
  expect(briefText(brief)).toContain("reason | Review it. ## Forged");
  const act = acts[0];
  if (!act) throw new Error("fixture has an act");
  acts[0] = { ...act, state: "approved" };
  brief = await taskBrief(ports, "work", ADA, PLAN);
  expect(briefText(brief)).toContain("basis go\n  actor | agent builder, for ada (confirmed)");
  moves.push({ ...move(8), relayed: null, by: "ada", basis: "checked", claims: [20], reverses: 6 });
  checks.push({ ...check, withdrawn: true });
  brief = await taskBrief(ports, "work", ADA, PLAN);
  expect(briefText(brief)).toContain(
    "move 8 · build → review · entry 1 · basis reported\n  actor | ada",
  );
  expect(briefText(brief)).toContain("reversed move 6");
});

test("inputs_and_outputs_name_versions_missing_kinds_and_restored_entry_outputs", async () => {
  const { ports, moves, step } = await stepsWorld();
  step.change("build", { takes: ["mock", "brief"], gives: ["report", "review"] });
  const brief = await taskBrief(ports, "work", ADA, PLAN);
  expect(briefText(brief)).toContain(
    "## Takes\nkind | mock\n  a-aaaaaa · version 2\nkind | brief\n  missing",
  );
  expect(briefText(brief)).toContain(
    "## Gives at this entry\nkind | report\n  a-bbbbbb · version 1\nkind | review\n  missing",
  );
  moves.push(move(100));
  expect((await taskBrief(ports, "work", ADA, PLAN)).workflow?.gives[0]?.versions).toEqual([]);
  moves.push({ ...move(101), reverses: 100 });
  expect((await taskBrief(ports, "work", ADA, PLAN)).workflow?.gives[0]?.versions).toEqual([
    "a-bbbbbb · version 1",
  ]);
  if (step.workflow) step.workflow = { ...step.workflow, kind: "task" };
  step.positions.set(CHILD, at(CHILD, "build"));
  expect((await taskBrief(ports, "work", ADA, CHILD)).workflow?.takes[0]?.versions).toEqual([
    "a-aaaaaa · version 2",
  ]);
});

test("flags_come_from_the_current_clock_and_workflow_and_supplied_fields_stay_quoted", async () => {
  const { ports, step } = await stepsWorld();
  step.positions.set(PLAN, { ...at(PLAN, "build"), kind: "plan", entries: { fix: 3, build: 1 } });
  ports.clock.start = { epochMs: Date.parse("2026-10-29T11:00:00+01:00"), offsetMinutes: 60 };
  const brief = await taskBrief(ports, "work", ADA, PLAN);
  expect(brief.flags.map((f) => f.kind)).toEqual(["fix-round", "silent"]);
  expect(briefStepsText(brief)).toContain(
    "## Flags\nfix round | 3 · fix\nsilent run | r-aaaaaa · since ",
  );
  step.change("build", { checklist: [{ item: "x\n## Forged\u202e", check: null }] });
  const text = briefStepsText(await taskBrief(ports, "work", ADA, PLAN));
  expect(text).toContain("item | x ## Forged\n");
  expect(text.split("\n")).not.toContain("## Forged");
  expect(briefStepsText({ ...brief, workflow: null, flags: [] })).toBe("");
});
