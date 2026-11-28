import { afterEach, expect, test } from "bun:test";
import { Conflict } from "#app";
import { type LodgeDatabase, openDatabase, rebuild, SqliteAccounts, SqliteProjects } from "#store";
import { FixedClock } from "../app/fakes.ts";

const opened: LodgeDatabase[] = [];
afterEach(async () => {
  for (const db of opened.splice(0)) await db.close();
});
async function fixture() {
  const database = await openDatabase(":memory:");
  opened.push(database);
  const clock = new FixedClock();
  return { database, clock, accounts: new SqliteAccounts(database, clock) };
}
const before = "2026-10-29T09:30:00+01:00";
const expires = "2026-10-29T09:45:00+01:00";
const machine = {
  id: "m-aaaaaa",
  person: "author",
  label: "laptop",
  registered: before,
  revoked: null,
};
const keys = { server: "a".repeat(64), check: "b".repeat(64) };

test("machine_code_works_once", async () => {
  const { accounts } = await fixture();
  await accounts.issueMachineCode("code", "laptop", expires);
  expect(await accounts.spendMachineCode("code", before)).toEqual({ label: "laptop" });
  expect(await accounts.spendMachineCode("code", before)).toBeNull();
});
test("machine_code_is_refused_from_its_expiry", async () => {
  const { accounts } = await fixture();
  await accounts.issueMachineCode("code", "laptop", expires);
  expect(await accounts.spendMachineCode("code", expires)).toBeNull();
  expect(await accounts.spendMachineCode("unknown", before)).toBeNull();
});
test("newer_machine_code_supersedes_older", async () => {
  const { accounts, database } = await fixture();
  await accounts.issueMachineCode("old", "first", expires);
  await accounts.issueMachineCode("new", "second", expires);
  expect(await accounts.spendMachineCode("old", before)).toBeNull();
  expect(await accounts.spendMachineCode("new", before)).toEqual({ label: "second" });
  for (let i = 0; i < 2; i++) {
    expect(await accounts.spendMachineCode("old", before)).toBeNull();
    await rebuild(database);
  }
});
test("machine_keys_until_revoked", async () => {
  const { accounts } = await fixture();
  expect(await accounts.machineKeys(machine.id)).toBeNull();
  await accounts.addMachine(machine, keys);
  expect(await accounts.machineKeys(machine.id)).toEqual({ machine, keys });
  expect(await accounts.machines()).toEqual([machine]);
  expect(await accounts.revokeMachine(machine.id)).toBe(true);
  expect(await accounts.revokeMachine(machine.id)).toBe(false);
  expect(await accounts.revokeMachine("m-bbbbbb")).toBe(false);
  expect(await accounts.machineKeys(machine.id)).toBeNull();
  expect(await accounts.machines()).toEqual([{ ...machine, revoked: before }]);
});
test("duplicate_machine_id_is_a_conflict", async () => {
  const { accounts } = await fixture();
  await accounts.addMachine(machine, keys);
  await expect(accounts.addMachine({ ...machine, label: "other" }, keys)).rejects.toThrow(Conflict);
  expect(await accounts.machines()).toEqual([machine]);
});
test("machine_events_are_account_level_and_move_no_head", async () => {
  const { accounts, database, clock } = await fixture();
  await new SqliteProjects(database, clock).create("storage", "author", {});
  const heads = await database.db.selectFrom("heads").selectAll().execute();
  const count = (await database.db.selectFrom("events").selectAll().execute()).length;
  await accounts.issueMachineCode("code", "laptop", expires);
  await accounts.spendMachineCode("code", before);
  await accounts.addMachine(machine, keys);
  await accounts.revokeMachine(machine.id);
  const events = (await database.db.selectFrom("events").selectAll().execute()).slice(count);
  expect(events.map((e) => e.kind)).toEqual([
    "machine-code-issued",
    "machine-code-spent",
    "machine-registered",
    "machine-revoked",
  ]);
  expect(events.every((e) => e.project === "" && e.actor === "server")).toBe(true);
  expect(await database.db.selectFrom("heads").selectAll().execute()).toEqual(heads);
});
test("rebuild_restores_machines_and_codes", async () => {
  const { accounts, database } = await fixture();
  await accounts.issueMachineCode("code", "laptop", expires);
  await accounts.addMachine(machine, keys);
  await accounts.addMachine({ ...machine, id: "m-bbbbbb" }, keys);
  await accounts.revokeMachine("m-bbbbbb");
  for (const table of ["machine_codes", "machines"] as const) {
    const rows = await database.db.selectFrom(table).selectAll().execute();
    await database.db
      .insertInto(table)
      .values({ id: "stale", body: new TextEncoder().encode("{}"), seq: 999 })
      .execute();
    await rebuild(database);
    expect(await database.db.selectFrom(table).selectAll().execute()).toEqual(rows);
  }
  expect(await accounts.machineKeys(machine.id)).toEqual({ machine, keys });
  expect(await accounts.machineKeys("m-bbbbbb")).toBeNull();
  expect(await accounts.spendMachineCode("code", before)).toEqual({ label: "laptop" });
});
