// What the session of a plan said it read to work the plan out: the last `plan-read` for it.
import { isCall, type Listed, type PlanCall } from "./planCalls.ts";

export type PlanReading = Omit<Extract<PlanCall, { tool: "plan-read" }>, "tool">;

export function readingOf(events: readonly Listed[], of: string): PlanReading | null {
  const last = events.findLast(
    (event): event is Listed & Extract<PlanCall, { tool: "plan-read" }> =>
      isCall(event, "plan-read") && event.of === of,
  );
  if (!last) return null;
  const { of: plan, records, contracts, shapes, files } = last;
  return { of: plan, records, contracts, shapes, files };
}
