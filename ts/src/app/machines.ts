import { mintId } from "#core";
import type { Accounts, Machine, MachineKeys } from "./accounts.ts";
import type { Clock } from "./ports.ts";
import { stampOf } from "./time.ts";

// api's hashSecret: hex SHA-256 of the UTF-8 text.
export type Hash = (text: string) => string;
export type MachineAccounts = Pick<
  Accounts,
  "setup" | "issueMachineCode" | "spendMachineCode" | "addMachine"
>;
type Random = (bytes: number) => Uint8Array;
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LIFE_MS = 15 * 60 * 1000;

function base32(entropy: Uint8Array, length: number): string {
  let bits = 0,
    value = 0,
    text = "";
  for (const byte of entropy) {
    value = ((value << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5 && text.length < length) {
      bits -= 5;
      text += CODE_ALPHABET[(value >>> bits) & 31];
    }
  }
  return text;
}
function codeHash(hash: Hash, code: string): string {
  return hash(code.toLowerCase().replace(/[-\s]/gu, ""));
}
export function machineKeysFor(hash: Hash, token: string): MachineKeys {
  return {
    server: hash(`lodge server key:${token}`),
    check: hash(hash(`lodge runner key:${token}`)),
  };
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
  const spent = await accounts.spendMachineCode(codeHash(hash, code), now);
  if (spent === null) return null;
  const token = `lodgem_${base32(random(33), 52).toLowerCase()}`;
  const machine: Machine = {
    id: mintId("m", random(6)),
    person: setup.person,
    label: spent.label,
    registered: now,
    revoked: null,
  };
  await accounts.addMachine(machine, machineKeysFor(hash, token));
  return { machine, token };
}
