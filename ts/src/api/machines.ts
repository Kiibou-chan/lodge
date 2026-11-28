import { type Actor, machineCode, registerMachine } from "#app";
import { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import type { ApiOptions, Runners } from "./options.ts";
import { checkLabel, hashSecret } from "./tokens.ts";

export const MACHINE_REGISTER = "machine-register";
const fields: Readonly<Record<string, readonly string[]>> = {
  "machine-code": ["label"],
  machines: [],
  "machine-revoke": ["machine"],
};
export function isMachineOperation(operation: string): boolean {
  return Object.hasOwn(fields, operation);
}
// Closes the revoked machine's link, which answers its pending starts lost, then stops each local
// session placed on it, with the sessions below; a cloud session runs off the machine and stays.
async function revoked(runners: Runners, actor: Actor, machine: string): Promise<void> {
  runners.hub.revoke(machine);
  for (const { project, placement } of await runners.placements.liveOn(machine))
    if (placement.kind !== "cloud") await runners.dispatch.stop(actor, project, placement.session);
}
// The caller has checked that the actor is the signed-in person.
export async function machineOperation(
  options: ApiOptions,
  operation: string,
  body: Record<string, unknown>,
  actor: Actor,
): Promise<{ readonly result: unknown; readonly checkFailed: boolean }> {
  const args = new Args(operation, body);
  args.known(fields[operation] ?? []);
  const { accounts, clock, random } = options;
  if (operation === "machine-code") {
    const label = args.string("label");
    checkLabel(label);
    return {
      result: await machineCode(accounts, clock, random, hashSecret, label),
      checkFailed: false,
    };
  }
  if (operation === "machines") return { result: await accounts.machines(), checkFailed: false };
  const machine = args.string("machine");
  if (!(await accounts.revokeMachine(machine)))
    throw new ApiError("not-found", "no live machine with that ID");
  if (options.runners) await revoked(options.runners, actor, machine);
  return { result: null, checkFailed: false };
}
export async function machineRegister(
  options: ApiOptions,
  body: Record<string, unknown>,
): Promise<unknown> {
  const args = new Args(MACHINE_REGISTER, body);
  args.known(["code"]);
  const { accounts, clock, random } = options;
  const registered = await registerMachine(
    accounts,
    clock,
    random,
    hashSecret,
    args.string("code"),
  );
  if (registered === null)
    throw new ApiError("unauthorised", "the machine code is wrong, spent, or expired");
  return registered;
}
