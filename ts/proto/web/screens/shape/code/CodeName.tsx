import { type CodeStyle, docLines, type Piece } from "../../../../shared/shapeCode.ts";
import { type Name, usesOf } from "../../../../shared/shapeMap.ts";
import { refsNote, stubLines } from "../../../../shared/shapeStub.ts";
import { CheckMark } from "../CheckMark.tsx";
import { touching, useShape } from "../context.ts";
import { CodeLines } from "./CodeLines.tsx";
import { stepTag } from "./tags.ts";

// A name another name takes, returns, or uses, as a piece that links to where it is defined.
const pieceOf = (name: Name): Piece => ({
  text: name.bare,
  link:
    name.side === "other"
      ? `${name.plan}:${name.path}:${name.bare}`
      : name.path
        ? `${name.path}:${name.bare}`
        : name.bare,
});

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
  readonly step: { readonly number: number; readonly lines: readonly number[] } | null;
  readonly go: (key: string) => void;
}

// The mark in the gutter: what the name is in the plan, or after the approval what changed since.
function markOf(name: Name, since: "new" | "changed" | null, after: boolean) {
  if (after) return since === null ? null : (`${since}-since` as const);
  return name.state === "new" || name.state === "changed" ? name.state : null;
}

// One name as code: its doc comment with the step and lines it serves, then its stub in the
// project's language, and the signature as the session wrote it where it did.
export function CodeName({ name, style, step, go }: Props) {
  const shape = useShape();
  const { pick, setPick, rowId, changes, checked } = shape;
  const key = name.key;
  const since = changes?.added.has(key) ? "new" : changes?.changed.has(key) ? "changed" : null;
  const mark = markOf(name, since, changes !== null);
  const picked = pick?.kind === "name" && pick.key === key;
  const label = mark ? `${MARK_WORDS[mark]}: select ${name.bare}` : `Select ${name.bare}`;
  const tag = stepTag(step?.number ?? null, step?.lines ?? []);
  const links = { takes: [] as Piece[], returns: [] as Piece[], uses: [] as Piece[] };
  for (const line of usesOf(shape.graph, key)) {
    const target = shape.graph.names.get(line.to);
    if (target) links[line.how].push(pieceOf(target));
  }
  const thing = {
    bare: name.bare,
    name: name.name,
    kind: name.kind,
    signature: name.signature,
    fields: name.fields,
    stored: name.stored,
    links,
  };
  const note = refsNote(thing);
  const doc = docLines(name.text, tag, style.language, note ? [note] : []);
  const stub = stubLines(thing, style);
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
      <pre class="code-block">
        <CodeLines lines={doc} go={go} />
        <CodeLines lines={stub} go={go} />
        {name.signature?.written && (
          <>
            <span class="code-line" data-comment>
              {"// As the plan's session wrote it, in the project's language\n"}
            </span>
            <span class="code-line">{`${name.signature.written}\n`}</span>
          </>
        )}
      </pre>
      <CheckMark texts={checked?.get(`${name.path}|${name.name}`)} />
    </div>
  );
}
