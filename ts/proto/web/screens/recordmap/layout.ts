// The boxes and curves of the records map, drawn where the shared layout put them: the areas as
// regions at the left with a card for each record, the contracts at the right line by line.
import type { RecordMap } from "../../../shared/recordMap.ts";
import { curveThrough } from "../../parts/drawing/wrap.ts";
import type { Layout } from "../../parts/layout/elk.ts";
import {
  AREA_GAP,
  AREA_PAD,
  areaId,
  BOW,
  CARD_GAP,
  type CurveKind,
  cardHeight,
  type Graph,
  type ItemKind,
} from "./graph.ts";

export interface Box {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly text: readonly string[];
}
export interface RecordBox extends Box {
  readonly record: RecordMap["areas"][number]["records"][number];
}
export interface AreaBox extends Box {
  readonly name: string;
  readonly count: number;
  readonly folded: boolean;
}
// kind "head": a contract's name. "line" or "point": one contract line, or one open point.
export interface ItemBox extends Box {
  readonly kind: ItemKind;
}
interface Curve {
  readonly from: string;
  readonly to: string;
  // asks: an open point about the record. replaced: a record and the later one in its place.
  readonly kind: CurveKind;
  // The SVG path.
  readonly d: string;
}
export interface Laid {
  readonly width: number;
  readonly height: number;
  readonly areas: readonly AreaBox[];
  readonly records: readonly RecordBox[];
  readonly items: readonly ItemBox[];
  readonly curves: readonly Curve[];
}

// The boxes and curves where the layout put them. A curve to a contract line leaves its record's
// right side and enters the line's left side level, or, where the contracts stand under the areas,
// bows out to the right to enter the line's right side; a curve between two records leaves one
// card's left side and bows out to enter the other's.
export function drawn(map: RecordMap, graph: Graph, laid: Layout, open: ReadonlySet<string>): Laid {
  const spot = (id: string) => laid.nodes.get(id) ?? { x: 0, y: 0, width: 0, height: 0 };
  const box = (id: string) => {
    const at = spot(id);
    return { id, x: at.x, y: at.y, w: at.width, h: at.height };
  };
  const areas = map.areas.map((area): AreaBox => {
    const id = areaId(area.name);
    const at = box(id);
    return {
      ...at,
      x: at.x - AREA_PAD,
      w: at.w + 2 * AREA_PAD,
      h: at.h - AREA_GAP,
      text: [area.name],
      name: area.name,
      count: area.records.length,
      folded: graph.folds && !open.has(area.name),
    };
  });
  const records = map.areas.flatMap((area) =>
    area.records.flatMap((record): RecordBox[] => {
      const text = graph.titles.get(record.key);
      const at = box(record.key);
      return text ? [{ ...at, y: at.y + CARD_GAP, h: at.h - 2 * CARD_GAP, text, record }] : [];
    }),
  );
  const items = [...graph.items].map(([id, { kind, text }]): ItemBox => {
    const at = kind === "head" ? box(`${id}|head`) : box(id);
    return { ...at, id, kind, text, h: kind === "head" ? at.h : cardHeight(text.length) };
  });
  const end = (id: string, side: "left" | "right") => {
    const at = spot(id);
    const y = at.y + (graph.anchors.get(id) ?? at.height / 2);
    return { x: side === "left" ? at.x : at.x + at.width, y };
  };
  const curves = graph.links.map((link): Curve => {
    if (link.kind !== "replaced" && !graph.stacked)
      return { ...link, d: curveThrough([end(link.from, "right"), end(link.to, "left")]) };
    if (link.kind !== "replaced") {
      const a = end(link.from, "right");
      const b = end(link.to, "right");
      const bow = Math.max(a.x, b.x) + BOW - 4;
      return { ...link, d: curveThrough([a, { x: bow, y: a.y }, { x: bow, y: b.y }, b]) };
    }
    const a = end(link.from, "left");
    const b = end(link.to, "left");
    const bow = a.x - BOW + 4;
    return { ...link, d: curveThrough([a, { x: bow, y: a.y }, { x: bow, y: b.y }, b]) };
  });
  return { width: laid.width, height: laid.height, areas, records, items, curves };
}
