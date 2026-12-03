import type { Name } from "../../../../shared/shapeMap.ts";
import { touching, useShape } from "../context.ts";
import { STATES } from "../words.ts";

export const CARD_WIDTH = 300;
export const CARD_HEAD = 32;
export const STORED = 20;
export const FIELD = 40;

const FIELD_STATES = { new: "New", changed: "Changed", removed: "Removed" } as const;

// The words of a data structure's pill: its state, or the part it comes from.
const pillOf = (name: Name) =>
  name.side === "other"
    ? `From ${name.planName}, ${name.built ? "built" : "not built"}`
    : name.state
      ? STATES[name.state]
      : null;

// One data structure: its name and state, where it is stored, and a row for each field with its
// type and, under it, what it means.
export function DataCard({ name, height }: { readonly name: Name; readonly height: number }) {
  const shape = useShape();
  const { graph, pick, setPick } = shape;
  const picked = pick?.kind === "name" && pick.key === name.key;
  const lines = new Map(
    graph.held
      .filter((line) => line.from === name.key)
      .map((line) => [line.field, graph.names.get(line.to)?.bare ?? line.to]),
  );
  // A type that names a thing as path:name or plan:path:name shows the thing's bare name.
  const typeText = (field: string, type: string) => {
    const bare = lines.get(field);
    return bare === undefined ? type : type.replace(/[\w.-]+:[^\s,]+/, bare);
  };
  const pill = pillOf(name);
  return (
    <foreignObject width={CARD_WIDTH} height={height}>
      <div
        class="data-card"
        data-picked={picked || undefined}
        data-near={touching(shape).has(name.key) || undefined}
      >
        <button
          type="button"
          class="data-head"
          style={{ height: `${CARD_HEAD}px` }}
          aria-pressed={picked}
          onClick={() => setPick(picked ? null : { kind: "name", key: name.key })}
        >
          <code>{name.bare}</code>
          {pill && <span class="tag">{pill}</span>}
        </button>
        {name.stored && (
          <p class="meta data-stored" style={{ height: `${STORED}px` }}>
            Stored in {name.stored}
          </p>
        )}
        <ul>
          {name.fields.map((field) => (
            <li key={field.name} class="data-field" style={{ height: `${FIELD}px` }}>
              <span class="data-field-head">
                <code>{field.name}</code>
                {field.type && (
                  <span class="data-type" data-line={lines.has(field.name) || undefined}>
                    {typeText(field.name, field.type)}
                  </span>
                )}
                {name.state === "changed" && field.state && (
                  <span class="tag">{FIELD_STATES[field.state]}</span>
                )}
              </span>
              <span class="meta data-meaning" title={field.text}>
                {field.text}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </foreignObject>
  );
}
