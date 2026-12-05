import { Link } from "wouter-preact";
import { shapePagePath } from "../../../parts/taskPaths.ts";
import { inStep, touching, useShape } from "../context.ts";
import { HEAD, ROW } from "./folderLayout.ts";

// A name of the shape as a row: its short name, and how many use it where many do. Picking it picks
// the name, whose uses and users stand out.
export function MapName({ nameKey: key }: { readonly nameKey: string }) {
  const shape = useShape();
  const { graph, pick, setPick, step, changes } = shape;
  const name = graph.names.get(key);
  if (!name) return null;
  const users = graph.lines.filter((line) => line.to === key).length;
  const picked = pick?.kind === "name" && pick.key === key;
  return (
    <button
      type="button"
      class="map-row"
      style={{ height: `${ROW}px` }}
      title={`${name.name}\n${name.text}`}
      aria-pressed={picked}
      data-near={touching(shape).has(key) || undefined}
      data-step={(step !== "all" && inStep(step, name.step)) || undefined}
      data-since={
        changes?.added.has(key) ? "new" : changes?.changed.has(key) ? "changed" : undefined
      }
      onClick={() => setPick(picked ? null : { kind: "name", key })}
    >
      <code>{name.bare}</code>
      {graph.hubs.has(key) && <span class="meta">Used by {users}</span>}
    </button>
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
    <foreignObject width={width} height={HEAD}>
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
