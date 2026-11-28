import { base32, keyCheck, mintId, runnerKey, serverKey } from "#core";
import type { Accounts, Machine, MachineKeys } from "./accounts.ts";
import type { Clock } from "./ports.ts";
import { stampOf } from "./time.ts";

// api's hashSecret: hex SHA-256 of the UTF-8 text.
export type Hash = (text: string) => string;
export type MachineAccounts = Pick<Accounts, "setup" | "issueMachineCode" | "spendMachineCode">;
type Random = (bytes: number) => Uint8Array;
const CODE_LIFE_MS = 15 * 60 * 1000;

function codeHash(hash: Hash, code: string): string {
  return hash(code.toLowerCase().replace(/[-\s]/gu, ""));
}
export function machineKeysFor(token: string): MachineKeys {
  return { server: serverKey(token), check: keyCheck(runnerKey(token)) };
}
export async function machineCode(
  accounts: MachineAccounts,
  clock: Clock,
  random: Random,
  hash: Hash,
  label: string,
): Promise<{ readonly code: string; readonly expires: string }> {
  const code = base32(random(13), 20);
  const now = clock.now();
  const expires = stampOf({ ...now, epochMs: now.epochMs + CODE_LIFE_MS });
  await accounts.issueMachineCode(codeHash(hash, code), label, expires);
  return { code: code.match(/.{5}/gu)?.join("-") ?? "", expires };
}
export async function registerMachine(
  accounts: MachineAccounts,
  clock: Clock,
  random: Random,
  hash: Hash,
  code: string,
): Promise<{ readonly machine: Machine; readonly token: string } | null> {
  const setup = await accounts.setup();
  if (setup === null) return null;
  const now = stampOf(clock.now());
  const token = `lodgem_${base32(random(33), 52).toLowerCase()}`;
  const machine = await accounts.spendMachineCode(codeHash(hash, code), now, (label) => ({
    machine: {
      id: mintId("m", random(6)),
      person: setup.person,
      label,
      registered: now,
      revoked: null,
    },
    keys: machineKeysFor(token),
  }));
  return machine === null ? null : { machine, token };
}
