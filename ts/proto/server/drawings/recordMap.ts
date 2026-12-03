// A project's records as a map, read from its chat's list alone: the records by area, the contract
// of each part and subpart, the open points, and what ties them together.
import { planningOf, stepsOf } from "../../shared/plans.ts";
import type { MapGroup, MapLink, MapPoint, MapRecord, RecordMap } from "../../shared/recordMap.ts";
import { visible } from "../../shared/takeback.ts";
import { heldOf } from "../chats/entries.ts";
import { openPoints } from "../chats/points.ts";
import { standing } from "../chats/standing.ts";
import type { ChatEvent } from "../chats/types.ts";

type Added = Extract<ChatEvent, { tool: "add" }>;
const NO_AREA = "No area";
const BUILT = new Set(["built", "look"]);

// What took each record's place: the later record that replaces, extends, or folds it in.
function replacements(added: readonly Added[]): ReadonlyMap<string, string> {
  const keysOf = new Map(added.map((add) => [add.record, heldOf(add)]));
  const by = new Map<string, string>();
  for (const add of added) {
    const now = heldOf(add);
    const first = now[0]?.key;
    if (first === undefined) continue;
    for (const old of keysOf.get(add.replaces ?? "") ?? [])
      by.set(old.key, now.find((each) => each.entry === old.entry)?.key ?? first);
    for (const old of [add.extends, ...(add.merges ?? [])])
      if (old !== undefined && old !== first) by.set(old, first);
  }
  return by;
}

export function recordMapOf(all: readonly ChatEvent[]): RecordMap {
  const events = visible(all);
  const planning = planningOf(events);
  const roadmap = standing({ events });
  const steps = [...stepsOf(planning.plans).values()];
  const added = events.filter(
    (event): event is Added => event.kind === "call" && event.tool === "add",
  );
  const replaced = replacements(added);
  const points = openPoints(events);
  const pointsAbout = (key: string) =>
    points.filter((point) => point.about === key).map((point) => point.id);
  // A replaced record has left its part; it is shown in the part of what replaced it.
  const partOf = (key: string, seen = new Set<string>()): string | null => {
    const held = roadmap.ofRecord.get(key);
    if (held !== undefined) return held;
    const next = replaced.get(key);
    if (next === undefined || seen.has(next)) return null;
    seen.add(key);
    return partOf(next, seen);
  };
  const areas = new Map<string, MapRecord[]>();
  for (const add of added)
    for (const held of heldOf(add)) {
      const area = add.area.trim() || NO_AREA;
      const record: MapRecord = {
        key: held.key,
        title: held.title,
        area,
        part: partOf(held.key),
        basis: add.basis,
        built: steps.some((step) => step.records.includes(held.key) && BUILT.has(step.state)),
        replacedBy: replaced.get(held.key) ?? null,
        points: pointsAbout(held.key),
      };
      areas.set(area, [...(areas.get(area) ?? []), record]);
    }
  const keys = new Set([...areas.values()].flat().map((record) => record.key));
  const groupOf = (of: string, name: string, sub: boolean): MapGroup => ({
    of,
    name,
    sub,
    lines: (planning.contracts.get(of)?.lines ?? []).map((line, at) => ({
      id: `${of}:${at + 1}`,
      n: at + 1,
      text: line.text,
      from: line.from.filter((key) => keys.has(key)),
    })),
    points: [],
  });
  const groups: MapGroup[] = roadmap.parts
    .filter((part) => part.state !== "dropped")
    .flatMap((part) => [
      groupOf(part.id, part.name, false),
      ...steps
        .filter((step) => step.sub && step.part === part.id)
        .map((step) => groupOf(step.id, step.name, true)),
    ]);
  const loose: MapPoint[] = [];
  for (const point of points) {
    const at = point.thread ?? roadmap.ofPoint.get(point.id) ?? point.part;
    const group = groups.findIndex((each) => each.of === at);
    const shown = { id: point.id, text: point.text };
    const into = groups[group];
    if (into) groups[group] = { ...into, points: [...into.points, shown] };
    else loose.push(shown);
  }
  const links: MapLink[] = [
    ...groups.flatMap((group) =>
      group.lines.flatMap((line) =>
        line.from.map((key): MapLink => ({ from: key, to: line.id, kind: "backs" })),
      ),
    ),
    ...[...replaced]
      .filter(([from, to]) => keys.has(from) && keys.has(to))
      .map(([from, to]): MapLink => ({ from, to, kind: "replaced" })),
  ];
  return {
    areas: [...areas].map(([name, records]) => ({ name, records })),
    groups,
    loose,
    links,
  };
}
