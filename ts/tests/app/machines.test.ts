import { expect, test } from "bun:test";
import { Conflict, machineCode, machineKeysFor, registerMachine } from "#app";
import { FixedClock, MemoryMachines } from "./fakes.ts";

const sha = (text: string) => new Bun.CryptoHasher("sha256").update(text).digest("hex");
function counting() {
  let counter = 0;
  return (n: number) => new Uint8Array(n).fill(++counter);
}

test("machine_keys_for_the_test_vector", () => {
  expect(machineKeysFor("lodgem_testvector")).toEqual({
    server: "1127704d04d363821f861ed6154be4a224b10d394b432f2598424ebcfffcf398",
    check: "5e6f3b47e903f0f65341039849765545a897c3f0c021768309389b91597700bf",
  });
});
test("machine_code_is_issued_for_fifteen_minutes", async () => {
  const accounts = new MemoryMachines();
  const issued = await machineCode(accounts, new FixedClock(), counting(), sha, "laptop");
  expect(issued.code).toMatch(/^[0-9A-Z]{5}(?:-[0-9A-Z]{5}){3}$/u);
  expect(issued.expires).toBe("2026-10-29T09:45:00+01:00");
  const hash = sha(issued.code.toLowerCase().replaceAll("-", ""));
  expect(accounts.codes).toEqual([{ hash, label: "laptop", expires: issued.expires }]);
});
test("registered_machine_keeps_no_form_of_the_token", async () => {
  const accounts = new MemoryMachines();
  const clock = new FixedClock();
  const random = counting();
  const { code } = await machineCode(accounts, clock, random, sha, "laptop");
  const registered = await registerMachine(accounts, clock, random, sha, ` ${code.toLowerCase()} `);
  if (registered === null) throw new Error("the code was refused");
  expect(registered.machine).toEqual({
    id: registered.machine.id,
    person: "author",
    label: "laptop",
    registered: "2026-10-29T09:30:00+01:00",
    revoked: null,
  });
  expect(registered.machine.id).toMatch(/^m-[0-9a-z]{6}$/u);
  expect(registered.token).toMatch(/^lodgem_[0-9a-z]{52}$/u);
  expect(accounts.added).toEqual([
    { machine: registered.machine, keys: machineKeysFor(registered.token) },
  ]);
  const stored = JSON.stringify(accounts.added);
  expect(stored).not.toContain(registered.token);
  expect(stored).not.toContain(sha(`lodge runner key:${registered.token}`));
  expect(await registerMachine(accounts, clock, random, sha, code)).toBeNull();
  expect(accounts.added).toHaveLength(1);
});
test("machine_code_is_refused_after_fifteen_minutes", async () => {
  const accounts = new MemoryMachines();
  const clock = new FixedClock();
  const { code } = await machineCode(accounts, clock, counting(), sha, "laptop");
  await clock.sleep(900);
  expect(await registerMachine(accounts, clock, counting(), sha, code)).toBeNull();
  expect(accounts.added).toEqual([]);
});
test("machine_code_is_refused_before_setup", async () => {
  const accounts = new MemoryMachines(null);
  const clock = new FixedClock();
  const { code } = await machineCode(accounts, clock, counting(), sha, "laptop");
  expect(await registerMachine(accounts, clock, counting(), sha, code)).toBeNull();
  expect(accounts.codes).toHaveLength(1);
});
test("machine_id_collision_keeps_the_code", async () => {
  const accounts = new MemoryMachines();
  const clock = new FixedClock();
  const { code } = await machineCode(accounts, clock, counting(), sha, "laptop");
  accounts.taken.add("m-111111");
  const same = () => new Uint8Array(33).fill(1);
  await expect(registerMachine(accounts, clock, same, sha, code)).rejects.toThrow(Conflict);
  expect(accounts.codes).toHaveLength(1);
  expect(await registerMachine(accounts, clock, counting(), sha, code)).not.toBeNull();
});
