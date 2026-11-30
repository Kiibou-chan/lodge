import type { Summary } from "../../api/records.ts";
import { openFlags } from "./flags.ts";

const DAY = 86_400_000;
// How long ago a decision in effect was made, the latest first.
const PERIODS = [
  { id: "today", title: "Today", days: 1 },
  { id: "week", title: "This week", days: 7 },
  { id: "month", title: "This month", days: 30 },
  { id: "earlier", title: "Earlier", days: Number.POSITIVE_INFINITY },
] as const;

export interface DecisionGroup {
  readonly id: string;
  readonly title: string;
  readonly records: readonly Summary[];
  // Folded until the person opens it.
  readonly foldedAtFirst: boolean;
}
export const awaiting = (records: readonly Summary[]) =>
  records.filter((record) => record.status === "current" && openFlags(record).length > 0);

// Decisions in the order the person is likely to want them: the ones that await her, then the
// ones in effect by how long ago they were made, then the ones no longer in effect.
export function grouped(records: readonly Summary[], now = Date.now()): DecisionGroup[] {
  const waits = awaiting(records);
  const settled = records.filter(
    (record) => record.status === "current" && !waits.includes(record),
  );
  const age = (record: Summary) => (now - Date.parse(record.date)) / DAY;
  const periods = PERIODS.map(({ id, title, days }, at) => ({
    id,
    title,
    records: settled.filter(
      (record) =>
        age(record) < days && age(record) >= (PERIODS[at - 1]?.days ?? Number.NEGATIVE_INFINITY),
    ),
    foldedAtFirst: false,
  }));
  return [
    { id: "await", title: "Waiting for you", records: waits, foldedAtFirst: false },
    ...periods,
    {
      id: "gone",
      title: "No longer in effect",
      records: records.filter((record) => record.status !== "current"),
      foldedAtFirst: true,
    },
  ].filter((group) => group.records.length > 0);
}
