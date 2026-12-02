import type { Area, Summary } from "../../api/records.ts";
import type { GroupBy } from "../../parts/GroupSwitch.tsx";
import { awaiting } from "./periods.ts";
import type { Placings } from "./placing.ts";

// The entries of the specification that are read together: one area, or one part of the roadmap.
export interface Group {
  // What the group's page is addressed by; never the ID of a record.
  readonly key: string;
  readonly title: string;
  readonly intro: string;
  readonly rows: readonly { readonly entry: Summary; readonly depth: number }[];
}
const KEY = /^[ap]\./u;
export const isGroupKey = (id: string) => KEY.test(id);

// The areas as groups, or the roadmap's parts with what belongs to each and, last, what belongs
// to none. An entry of two parts stands under both.
export function groupsOf(areas: readonly Area[], { parts, of }: Placings, by: GroupBy): Group[] {
  if (by === "area")
    return areas.map(({ name, title, intro, placed }) => ({
      key: `a.${name}`,
      title,
      intro,
      rows: placed,
    }));
  const entries = areas.flatMap((area) => area.placed.map(({ entry }) => ({ entry, depth: 0 })));
  const inPart = (part: string) =>
    entries.filter(({ entry }) => of.get(entry.id)?.parts.includes(part));
  return [
    ...parts.map((part) => ({
      key: `p.${part.id}`,
      title: part.name,
      intro: part.text,
      rows: inPart(part.id),
    })),
    {
      key: "p.none",
      title: "No part",
      intro: "These entries are not in the roadmap yet.",
      rows: entries.filter(({ entry }) => (of.get(entry.id)?.parts.length ?? 0) === 0),
    },
  ].filter((group) => group.rows.length > 0);
}

const has = (group: Group, entry: string) => group.rows.some((row) => row.entry.id === entry);
// The group whose page shows an entry: the one the person last read where it has the entry.
export const groupOf = (groups: readonly Group[], entry: string, last: string) =>
  groups.find((group) => group.key === last && has(group, entry)) ??
  groups.find((group) => has(group, entry));

// What a group's heading says about it wherever it is named.
export function factsOf(group: Group): string {
  const waits = awaiting(group.rows.map(({ entry }) => entry)).length;
  const entries = `${group.rows.length} ${group.rows.length === 1 ? "entry" : "entries"}`;
  return waits > 0 ? `${entries} · ${waits} waiting for you` : entries;
}
