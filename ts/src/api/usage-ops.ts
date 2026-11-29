import { taskFlags, taskUsage } from "#app";
import type { Args } from "./args.ts";
import type { ApiOptions } from "./options.ts";

export const USAGE_FIELDS: Readonly<Record<string, readonly string[]>> = {
  "task-usage": ["id"],
  "task-flags": ["id"],
};
export function isUsageOperation(operation: string): boolean {
  return Object.hasOwn(USAGE_FIELDS, operation);
}
export function usageOperation(options: ApiOptions, args: Args, project: string): Promise<unknown> {
  return args.operation === "task-usage"
    ? taskUsage(options, project, args.string("id"))
    : taskFlags(options, project, args.nullable("id"));
}
