import type { Name } from "../../../shared/shapeMap.ts";
import { thingKey } from "../../../shared/shapeRefs.ts";
import { count } from "../../parts/count.ts";
import { inStep, touching, useShape } from "./context.ts";
import { KINDS, STATES } from "./words.ts";

// A thing's name with its parameters and type quieter than the name itself.
function Signature({ name }: { readonly name: Name }) {
  return (
    <code class="shape-sig">
      <span class="shape-sig-name">{name.bare}</span>
      <span class="shape-sig-rest">{name.name.slice(name.bare.length)}</span>
    </code>
  );
}

function Row({ name, number }: { readonly name: Name; readonly number: number | null }) {
  const shape = useShape();
  const { graph, pick, setPick, rowId } = shape;
  const near = touching(shape);
  const kind = name.kind && KINDS[name.kind];
  const picked = pick?.kind === "name" && pick.key === name.key;
  return (
    <li
      id={rowId(name.key)}
      class="shape-row"
      data-picked={picked || undefined}
      data-near={near.has(name.key) || undefined}
    >
      <button
        type="button"
        class="shape-row-pick"
        aria-pressed={picked}
        onClick={() => setPick(picked ? null : { kind: "name", key: name.key })}
      >
        <span class="shape-row-head">
          {kind && <kind.icon size={13} aria-label={kind.word} />}
          <Signature name={name} />
          {name.state && name.state !== "new" && <span class="tag">{STATES[name.state]}</span>}
          <span class="tag shape-step-chip">{number === null ? "No step" : `Step ${number}`}</span>
        </span>
        <span class="shape-row-text">{name.text}</span>
      </button>
      {name.fields.length > 0 && (
        <ul class="shape-fields">
          {name.fields.map((field) => (
            <li key={field.name}>
              <code>{field.name}</code>
              {field.type && <span class="shape-field-type">{field.type}</span>}
              {field.text && <span class="meta">{field.text}</span>}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

// The shape as a list: a block for each file with a row for each name in it.
export function ShapeList() {
  const { plan, graph, step } = useShape();
  const numbers = new Map(
    plan.steps.filter((each) => !each.sub).map((each, at) => [each.id, at + 1]),
  );
  return (
    <div class="shape-list">
      {plan.shape.files.map((file) => {
        const names = file.things.flatMap(
          (thing) => graph.names.get(thingKey(file.path, thing.name)) ?? [],
        );
        const shown = names.filter((name) => inStep(step, name.step));
        if (shown.length === 0) return null;
        return (
          <section key={file.path} class="shape-file">
            <header>
              <code>{file.path}</code>
              <span class="tag">{file.state === "new" ? "New" : "Changed"}</span>
              <span class="meta">
                {shown.length === names.length
                  ? count(names.length, "name")
                  : `${shown.length} of ${names.length}`}
              </span>
            </header>
            <ul>
              {shown.map((name) => (
                <Row
                  key={name.key}
                  name={name}
                  number={name.step === null ? null : (numbers.get(name.step) ?? null)}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
