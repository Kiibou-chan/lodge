import { checkTask } from "#app";
import type { Args } from "./args.ts";
import type { ApiOptions } from "./options.ts";

export const CLAIM_FIELDS: Readonly<Record<string, readonly string[]>> = { "task-check": ["id"] };
export function isClaimOperation(operation: string): boolean {
  return Object.hasOwn(CLAIM_FIELDS, operation);
}
export function claimOperation(options: ApiOptions, args: Args, project: string): Promise<unknown> {
  return checkTask(options, project, args.string("id"));
}
