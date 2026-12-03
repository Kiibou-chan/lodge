import type { MapRecord, RecordMap } from "../../../shared/recordMap.ts";
import { RecordLink } from "../../parts/RecordLink.tsx";
import type { Picked } from "./lit.ts";

interface Props {
  readonly project: string;
  readonly map: RecordMap;
  readonly picked: Picked;
}

// The contract lines and points of the map by ID, each with its group's name.
function itemsOf(map: RecordMap) {
  const items = new Map<string, { text: string; group: string; point: boolean }>();
  for (const group of map.groups) {
    for (const line of group.lines)
      items.set(line.id, { text: `${line.n}. ${line.text}`, group: group.name, point: false });
    for (const point of group.points)
      items.set(point.id, { text: point.text, group: group.name, point: true });
  }
  for (const point of map.loose)
    items.set(point.id, { text: point.text, group: "No part", point: true });
  return items;
}

// What the picked record or contract line is, readable as a list below the map.
export function MapDetail({ project, map, picked }: Props) {
  if (picked === null)
    return (
      <p class="meta map-detail">
        Pick a record to see what follows from it, or a contract line to see the records behind it.
      </p>
    );
  const records = new Map<string, MapRecord>(
    map.areas.flatMap((area) => area.records.map((record) => [record.key, record])),
  );
  const items = itemsOf(map);
  const names = new Map(map.groups.map((group) => [group.of, group.name]));
  if (picked.kind === "record") {
    const record = records.get(picked.id);
    if (!record) return null;
    const backs = map.links.filter((link) => link.kind === "backs" && link.from === record.key);
    const after = record.replacedBy ? records.get(record.replacedBy) : undefined;
    const before = map.links.filter((link) => link.kind === "replaced" && link.to === record.key);
    return (
      <section class="map-detail" aria-live="polite">
        <h2>
          <RecordLink project={project} id={record.key}>
            {record.title}
          </RecordLink>
        </h2>
        <p class="meta">
          {record.area}
          {record.part !== null && ` · ${names.get(record.part) ?? "a part"}`} ·{" "}
          {record.basis === "said" ? "From your words" : "Written by the session"} ·{" "}
          {record.built ? "Built from" : "Nothing built from it yet"}
        </p>
        {after && (
          <p>
            Replaced by{" "}
            <RecordLink project={project} id={after.key}>
              {after.title}
            </RecordLink>
          </p>
        )}
        {before.map((link) => (
          <p key={link.from}>
            In place of{" "}
            <RecordLink project={project} id={link.from}>
              {records.get(link.from)?.title ?? link.from}
            </RecordLink>
          </p>
        ))}
        <h3>Backs</h3>
        {backs.length === 0 ? (
          <p class="meta">No contract line yet.</p>
        ) : (
          <ul>
            {backs.map((link) => (
              <li key={link.to}>
                {items.get(link.to)?.text} <span class="meta">({items.get(link.to)?.group})</span>
              </li>
            ))}
          </ul>
        )}
        {record.points.length > 0 && (
          <>
            <h3>Open points about it</h3>
            <ul>
              {record.points.map((point) => (
                <li key={point}>{items.get(point)?.text}</li>
              ))}
            </ul>
          </>
        )}
      </section>
    );
  }
  const item = items.get(picked.id);
  if (!item) return null;
  const behind = [
    ...map.links.filter((link) => link.kind === "backs" && link.to === picked.id),
  ].flatMap((link) => records.get(link.from) ?? []);
  const asking = [...records.values()].filter((record) => record.points.includes(picked.id));
  const shown = item.point ? asking : behind;
  return (
    <section class="map-detail" aria-live="polite">
      <h2>{item.text}</h2>
      <p class="meta">
        {item.point ? "Open point" : "Contract line"} of {item.group}
      </p>
      <h3>{item.point ? "About" : "The records behind it"}</h3>
      {shown.length === 0 ? (
        <p class="meta">
          {item.point ? "No record in particular." : "None: the session wrote this line."}
        </p>
      ) : (
        <ul>
          {shown.map((record) => (
            <li key={record.key}>
              <RecordLink project={project} id={record.key}>
                {record.title}
              </RecordLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
