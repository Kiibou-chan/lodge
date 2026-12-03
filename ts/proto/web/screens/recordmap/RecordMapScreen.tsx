import { useState } from "preact/hooks";
import { Link } from "wouter-preact";
import { readRecordMap } from "../../api/drawings.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { useWidth } from "../../parts/drawing/useWidth.ts";
import { ZoomPan } from "../../parts/drawing/ZoomPan.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { useLoad } from "../../parts/useLoad.ts";
import { projectPath } from "../../state/scope.ts";
import { FOLD_AT } from "./graph.ts";
import { litBy, type Picked } from "./lit.ts";
import { MapDetail } from "./MapDetail.tsx";
import { MapDrawing } from "./MapDrawing.tsx";
import { useMapLaid } from "./useMapLaid.ts";

// Below this width the map takes narrower cards.
const NARROW = 640;

export const recordMapPath = (project: string) => projectPath("records", project, "/map");

function Legend() {
  return (
    <p class="meta map-legend">
      <span class="key-built" aria-hidden="true" /> built from ·{" "}
      <span class="key-unbuilt" aria-hidden="true" /> nothing built from it yet ·{" "}
      <span class="key-point" aria-hidden="true">
        ?
      </span>{" "}
      open point · <span class="key-replaced" aria-hidden="true" /> replaced by a later record
    </p>
  );
}

// A project's records laid out by area, each with a curve to the contract lines it backs.
export function RecordMapScreen({ project }: { readonly project: string }) {
  const loaded = useLoad(() => readRecordMap(project), [project], "The map did not load");
  const { ref, width } = useWidth<HTMLDivElement>();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [picked, setPicked] = useState<Picked>(null);
  const map = loaded.data;
  const records = map ? map.areas.reduce((n, area) => n + area.records.length, 0) : 0;
  const lines = map ? map.groups.reduce((n, group) => n + group.lines.length, 0) : 0;
  const { laid, error } = useMapLaid(map, open, width < NARROW);
  const toggle = (name: string) => {
    const next = new Set(open);
    if (!next.delete(name)) next.add(name);
    setOpen(next);
  };
  return (
    <div class="drawing-page record-map">
      <header class="screen-head">
        <h1>Records as a map</h1>
        <Link href={recordPath(project)}>Records as a list</Link>
      </header>
      <Failure of={loaded} />
      {map && records === 0 && (
        <p class="empty">
          Records show here once the project's chat writes them.{" "}
          <Link href={projectPath("chat", project)}>Open the chat</Link>
        </p>
      )}
      {map && records > 0 && (
        <>
          <p class="meta">
            {count(records, "record")} in {count(map.areas.length, "area")} ·{" "}
            {count(lines, "contract line")} in {count(map.groups.length, "contract")}
          </p>
          <Legend />
          {records > FOLD_AT && (
            <p class="meta map-folding">
              Over {FOLD_AT} records: each area shows as a count until you open it.{" "}
              <Button
                variant="quiet"
                onClick={() =>
                  setOpen(
                    open.size === map.areas.length
                      ? new Set()
                      : new Set(map.areas.map((area) => area.name)),
                  )
                }
              >
                {open.size === map.areas.length ? "Fold every area" : "Open every area"}
              </Button>
            </p>
          )}
        </>
      )}
      <div ref={ref} class="drawing-frame">
        {error && <p class="meta">The map was not drawn: {error}</p>}
        {map && records > 0 && !laid && !error && <p class="meta">Drawing the map…</p>}
        {map && laid && records > 0 && (
          <ZoomPan room={width} width={laid.width} height={laid.height}>
            <MapDrawing
              laid={laid}
              lit={litBy(map, picked)}
              picked={picked}
              onPick={setPicked}
              onArea={toggle}
            />
          </ZoomPan>
        )}
      </div>
      {map && records > 0 && <MapDetail project={project} map={map} picked={picked} />}
    </div>
  );
}
