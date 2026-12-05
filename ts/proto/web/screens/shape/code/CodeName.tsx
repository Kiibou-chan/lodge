import type { CodeStyle } from "../../../../shared/shapeCode.ts";
import { isData } from "../../../../shared/shapeData.ts";
import { type Anchors, docTags, type StepInfo } from "../../../../shared/shapeDoc.ts";
import type { Name } from "../../../../shared/shapeMap.ts";
import { refsNote, stubLines } from "../../../../shared/shapeStub.ts";
import { CheckMark } from "../CheckMark.tsx";
import { touching, useShape } from "../context.ts";
import { CodeLines, Pieces } from "./CodeLines.tsx";
import { Declaration } from "./Declaration.tsx";
import { DocTags } from "./DocTags.tsx";
import { thingOf } from "./thing.ts";

const MARK_WORDS = {
  new: "New",
  changed: "Changed",
  "new-since": "New since the approval",
  "changed-since": "Changed since the approval",
} as const;

interface Props {
  readonly name: Name;
  readonly style: CodeStyle;
  // The step that writes it, counted from 1, and the lines of the contract it serves.
  readonly step: StepInfo | null;
  readonly anchors: Anchors;
  readonly go: (key: string) => void;
}

// The mark in the gutter: what the name is in the plan, or after the approval what changed since.
function markOf(name: Name, since: "new" | "changed" | null, after: boolean) {
  if (after) return since === null ? null : (`${since}-since` as const);
  return name.state === "new" || name.state === "changed" ? name.state : null;
}

// One name as documentation: its description in prose, tags for the step and lines it serves and
// where it is kept, then its declaration in the project's language, and the signature as the
// session wrote it where it did.
export function CodeName({ name, style, step, anchors, go }: Props) {
  const shape = useShape();
  const { pick, setPick, rowId, changes, checked } = shape;
  const key = name.key;
  const since = changes?.added.has(key) ? "new" : changes?.changed.has(key) ? "changed" : null;
  const mark = markOf(name, since, changes !== null);
  const picked = pick?.kind === "name" && pick.key === key;
  const label = mark ? `${MARK_WORDS[mark]}: select ${name.bare}` : `Select ${name.bare}`;
  const thing = thingOf(shape.graph, name);
  const data = isData(thing);
  const tags = docTags(step, data ? name.stored : null, anchors);
  const note = refsNote(thing);
  return (
    <div
      id={rowId(key)}
      class="code-name"
      data-picked={picked || undefined}
      data-near={touching(shape).has(key) || undefined}
      data-mark={mark ?? undefined}
    >
      <div class="code-gutter">
        <button
          type="button"
          class="code-pick"
          aria-pressed={picked}
          aria-label={label}
          title={label}
          onClick={() => setPick(picked ? null : { kind: "name", key })}
        />
      </div>
      <div class="code-body">
        <h3 class="code-heading">
          <code>{name.bare}</code>
        </h3>
        {name.text !== "" && <p class="code-doc">{name.text}</p>}
        <DocTags tags={tags} />
        {note && (
          <p class="code-refs">
            <Pieces pieces={note} graph={shape.graph} go={go} />
          </p>
        )}
        {data ? (
          <Declaration
            name={name.bare}
            fields={name.fields}
            style={style}
            graph={shape.graph}
            go={go}
          />
        ) : (
          <pre class="code-block">
            <CodeLines lines={stubLines(thing, style)} graph={shape.graph} go={go} />
          </pre>
        )}
        {name.signature?.written && (
          <>
            <p class="code-refs">As the plan's session wrote it, in the project's language</p>
            <pre class="code-block">
              <span class="code-line">{name.signature.written}</span>
            </pre>
          </>
        )}
      </div>
      <CheckMark texts={checked?.get(`${name.path}|${name.name}`)} />
    </div>
  );
}
