// What a picked record or contract line lights up on the map. A record lights what follows from
// it: the records that replaced it or that it replaced, the contract lines it and they back, and
// the open points about it. A contract line or a point lights the records behind it.
import type { RecordMap } from "../../../shared/recordMap.ts";

export type Picked = { readonly kind: "record" | "item"; readonly id: string } | null;

function chainOf(map: RecordMap, key: string): ReadonlySet<string> {
  const chain = new Set([key]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const link of map.links)
      if (link.kind === "replaced" && chain.has(link.from) !== chain.has(link.to)) {
        chain.add(link.from);
        chain.add(link.to);
        grew = true;
      }
  }
  return chain;
}

// The IDs of the records, contract lines, and points that are lit; null where nothing is picked.
export function litBy(map: RecordMap, picked: Picked): ReadonlySet<string> | null {
  if (picked === null) return null;
  const records = map.areas.flatMap((area) => area.records);
  if (picked.kind === "record") {
    const chain = chainOf(map, picked.id);
    const lines = map.links.filter((link) => link.kind === "backs" && chain.has(link.from));
    const points = records.filter((record) => chain.has(record.key)).flatMap((r) => r.points);
    return new Set([...chain, ...lines.map((link) => link.to), ...points]);
  }
  const behind = [
    ...map.links
      .filter((link) => link.kind === "backs" && link.to === picked.id)
      .map((l) => l.from),
    ...records.filter((record) => record.points.includes(picked.id)).map((record) => record.key),
  ];
  return new Set([picked.id, ...behind]);
}
