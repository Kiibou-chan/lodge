import type { Area, Summary } from "../../api/records.ts";
import { byPart, NO_PART } from "../../parts/byPart.ts";
import { count } from "../../parts/count.ts";
import type { GroupBy } from "../../parts/GroupSwitch.tsx";
import { awaiting } from "./flags.ts";
import type { Placings } from "./placing.ts";

// The entries of the specification that are read together: one area, or one part of the roadmap.
export interface Group {
  // What the group's page is addressed by; never the ID of a record.
  readonly key: string;
  // The name of the area the group is, where it is one.
  readonly area?: string;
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
      area: name,
      title,
      intro,
      rows: placed,
    }));
  const entries = areas.flatMap((area) => area.placed.map(({ entry }) => ({ entry, depth: 0 })));
  return byPart(parts, entries, ({ entry }) => of.get(entry.id)?.parts ?? []).map(
    ({ part, rows }) =>
      part
        ? { key: `p.${part.id}`, title: part.name, intro: part.text, rows }
        : {
            key: "p.none",
            title: NO_PART,
            intro: "These entries are not in the roadmap yet.",
            rows,
          },
  );
}

// The group whose page shows a record: the one the person last read where it has the record,
// or else the first that has it.
export const holderOf = <G extends { readonly key: string }>(
  groups: readonly G[],
  last: string,
  has: (group: G) => boolean,
) => groups.find((group) => group.key === last && has(group)) ?? groups.find(has);
export const groupOf = (groups: readonly Group[], entry: string, last: string) =>
  holderOf(groups, last, (group) => group.rows.some((row) => row.entry.id === entry));

// What a group's heading says about it wherever it is named.
export function factsOf(group: Group): string {
  const waits = awaiting(group.rows.map(({ entry }) => entry)).length;
  const entries = count(group.rows.length, "entry", "entries");
  return waits > 0 ? `${entries} · ${waits} waiting for you` : entries;
}
