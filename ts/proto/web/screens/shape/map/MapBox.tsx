import { Link } from "wouter-preact";
import type { FileBox } from "../../../../shared/shapeMap.ts";
import { count } from "../../../parts/count.ts";
import { shapePagePath } from "../../../parts/taskPaths.ts";
import { inStep, touching, useShape } from "../context.ts";
import { HEAD, ROW, TALL_HEAD } from "./mapBoxes.ts";

interface FileProps {
  readonly file: FileBox;
  readonly width: number;
  // Whether the file is folded to one box, and the way to fold or open it where the map folds.
  readonly folded: boolean;
  readonly onToggle: (() => void) | null;
}
// One file on the map: its path, and a row for each name, or one line with how many it has.
export function MapFile({ file, width, folded, onToggle }: FileProps) {
  const shape = useShape();
  const { graph, pick, setPick, step, changes } = shape;
  const near = touching(shape);
  const height = folded ? TALL_HEAD : HEAD + file.names.length * ROW;
  const head = (
    <>
      <code class="map-path">{file.path}</code>
      {folded && <span class="meta">{count(file.names.length, "name")}</span>}
    </>
  );
  return (
    <foreignObject width={width} height={height}>
      <div class="map-card">
        {onToggle ? (
          <button
            type="button"
            class="map-head"
            style={{ height: `${folded ? TALL_HEAD : HEAD}px` }}
            aria-expanded={!folded}
            title={folded ? "Open this file" : "Fold this file"}
            onClick={onToggle}
          >
            {head}
          </button>
        ) : (
          <div class="map-head" style={{ height: `${HEAD}px` }}>
            {head}
          </div>
        )}
        {!folded &&
          file.names.map((key) => {
            const name = graph.names.get(key);
            if (!name) return null;
            const users = graph.lines.filter((line) => line.to === key).length;
            const picked = pick?.kind === "name" && pick.key === key;
            return (
              <button
                key={key}
                type="button"
                class="map-row"
                style={{ height: `${ROW}px` }}
                title={`${name.name}\n${name.text}`}
                aria-pressed={picked}
                data-near={near.has(key) || undefined}
                data-step={(step !== "all" && inStep(step, name.step)) || undefined}
                data-since={
                  changes?.added.has(key)
                    ? "new"
                    : changes?.changed.has(key)
                      ? "changed"
                      : undefined
                }
                onClick={() => setPick(picked ? null : { kind: "name", key })}
              >
                <code>{name.bare}</code>
                {graph.hubs.has(key) && <span class="meta">Used by {users}</span>}
              </button>
            );
          })}
      </div>
    </foreignObject>
  );
}

// A name at the edge of the map: a thing of another plan, with whether it is built and a link to
// that plan's shape of the code, or a thing outside the code.
export function MapEdge({ name: key, width }: { readonly name: string; readonly width: number }) {
  const shape = useShape();
  const { graph, pick, setPick, project } = shape;
  const name = graph.names.get(key);
  if (!name) return null;
  const picked = pick?.kind === "name" && pick.key === key;
  return (
    <foreignObject width={width} height={TALL_HEAD}>
      <div class="map-card map-edge" data-near={touching(shape).has(key) || undefined}>
        <button
          type="button"
          class="map-row"
          title={`${name.name}\n${name.text}`}
          aria-pressed={picked}
          onClick={() => setPick(picked ? null : { kind: "name", key })}
        >
          <code>{name.bare}</code>
        </button>
        {name.side === "other" && name.plan ? (
          <Link class="meta map-from" href={shapePagePath(project, name.plan)}>
            From {name.planName}, {name.built ? "built" : "not built"}
          </Link>
        ) : (
          <span class="meta map-from">Outside the code</span>
        )}
      </div>
    </foreignObject>
  );
}
