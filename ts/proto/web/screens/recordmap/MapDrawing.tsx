import { count } from "../../parts/count.ts";
import { Pressable } from "../../parts/drawing/Pressable.tsx";
import { PAD, ROW } from "./graph.ts";
import type { AreaBox, Box, ItemBox, Laid, RecordBox } from "./layout.ts";
import type { Picked } from "./lit.ts";

interface Props {
  readonly laid: Laid;
  readonly lit: ReadonlySet<string> | null;
  readonly picked: Picked;
  readonly onPick: (picked: Picked) => void;
  readonly onArea: (name: string) => void;
}

// Lines of text in a box, from its top left.
function Lines({ box, dx = PAD, class: style }: { box: Box; dx?: number; class?: string }) {
  return (
    <text x={box.x + dx} y={box.y + PAD + 11} class={style}>
      {box.text.map((line, at) => (
        <tspan key={at} x={box.x + dx} dy={at === 0 ? 0 : ROW}>
          {line}
        </tspan>
      ))}
    </text>
  );
}
const Card = ({ box }: { box: Box }) => (
  <rect class="card-box" x={box.x} y={box.y} width={box.w} height={box.h} rx={4} />
);

function RecordCard({ box, state, onPick }: { box: RecordBox; state: string; onPick: () => void }) {
  const { record } = box;
  const marks = [
    record.built ? "Built from" : "Nothing built from it yet",
    ...(record.replacedBy ? ["Replaced by a later record"] : []),
    ...(record.points.length > 0 ? ["An open point asks about it"] : []),
  ];
  return (
    <Pressable
      class={`map-card map-record${record.replacedBy ? " replaced" : ""}`}
      state={state}
      label={`${record.title}. ${marks.join(". ")}.`}
      onPress={onPick}
    >
      <title>{`${record.title}\n${marks.join(" · ")}`}</title>
      <Card box={box} />
      <circle
        class={record.built ? "mark-built" : "mark-unbuilt"}
        cx={box.x + 9}
        cy={box.y + PAD + 7}
        r={3.5}
      />
      {record.points.length > 0 && (
        <text class="mark-point" x={box.x + box.w - 12} y={box.y + PAD + 11}>
          ?
        </text>
      )}
      <Lines box={box} dx={18} />
    </Pressable>
  );
}

function AreaRegion({ box, lit, onArea }: { box: AreaBox; lit: boolean; onArea: () => void }) {
  return (
    <g class={`map-area${box.folded ? " folded" : ""}`} data-state={lit ? "lit" : undefined}>
      <rect class="region-box" x={box.x} y={box.y} width={box.w} height={box.h} rx={6} />
      <Pressable
        class="map-area-head"
        label={box.folded ? `Open ${box.name}, ${count(box.count, "record")}` : `Fold ${box.name}`}
        expanded={!box.folded}
        onPress={onArea}
      >
        <text x={box.x + 8} y={box.y + (box.folded ? 21 : 15)}>
          {box.folded ? `▸ ${box.name}` : box.name}
          {box.folded && <tspan class="map-area-count">{` · ${count(box.count, "record")}`}</tspan>}
        </text>
      </Pressable>
    </g>
  );
}

function Item({ box, state, onPick }: { box: ItemBox; state: string; onPick: () => void }) {
  const point = box.kind === "point";
  const words = box.text.join(" ");
  return (
    <Pressable
      class={`map-card map-${box.kind}`}
      state={state}
      label={point ? `Open point: ${words}` : `Contract line ${words}`}
      onPress={onPick}
    >
      <Card box={box} />
      {point && (
        <text class="mark-point" x={box.x + 6} y={box.y + PAD + 11}>
          ?
        </text>
      )}
      <Lines box={box} dx={point ? 18 : PAD} />
    </Pressable>
  );
}

// The records map: areas at the left, contracts at the right, and curves between them. Esc or a
// press on the background lets go of what is picked.
export function MapDrawing({ laid, lit, picked, onPick, onArea }: Props) {
  const stateOf = (id: string) =>
    lit === null ? "" : lit.has(id) ? (picked?.id === id ? "picked" : "lit") : "dim";
  const areaLit = (box: AreaBox) =>
    box.folded &&
    lit !== null &&
    laid.curves.some((curve) => curve.from === box.id && lit.has(curve.to));
  return (
    <svg
      class="map-drawing"
      width={laid.width}
      height={laid.height}
      viewBox={`0 0 ${laid.width} ${laid.height}`}
      aria-label="Records and the contract lines they back"
      onClick={() => onPick(null)}
      onKeyDown={(event) => {
        if (event.key === "Escape") onPick(null);
      }}
    >
      {laid.areas.map((box) => (
        <AreaRegion key={box.id} box={box} lit={areaLit(box)} onArea={() => onArea(box.name)} />
      ))}
      {laid.curves.map((curve) => {
        const on = lit !== null && (lit.has(curve.from) || curve.from.startsWith("area:"));
        const state = lit === null ? undefined : on && lit.has(curve.to) ? "lit" : "dim";
        return (
          <path
            key={`${curve.from}>${curve.to}`}
            class={`map-curve ${curve.kind}`}
            data-state={state}
            d={curve.d}
          />
        );
      })}
      {laid.records.map((box) => (
        <RecordCard
          key={box.id}
          box={box}
          state={stateOf(box.id)}
          onPick={() => onPick({ kind: "record", id: box.id })}
        />
      ))}
      {laid.items.map((box) =>
        box.kind === "head" ? (
          <Lines key={box.id} box={{ ...box, y: box.y - PAD }} dx={0} class="map-group" />
        ) : (
          <Item
            key={box.id}
            box={box}
            state={stateOf(box.id)}
            onPick={() => onPick({ kind: "item", id: box.id })}
          />
        ),
      )}
    </svg>
  );
}
