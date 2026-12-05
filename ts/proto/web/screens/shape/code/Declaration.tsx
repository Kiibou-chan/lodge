import { type CodeStyle, code } from "../../../../shared/shapeCode.ts";
import { declarationOf, type FieldRow, fieldRow } from "../../../../shared/shapeDoc.ts";
import type { Field } from "../../../../shared/shapeTypes.ts";
import { CodeLines, type Graph, Pieces } from "./CodeLines.tsx";

interface Props {
  readonly name: string;
  readonly fields: readonly Field[];
  readonly style: CodeStyle;
  readonly graph: Graph;
  readonly go: (key: string) => void;
}

const STATE_WORDS = { new: "New", changed: "Changed", removed: "Taken out" } as const;

function Row({
  row,
  graph,
  go,
}: {
  readonly row: FieldRow;
  readonly graph: Graph;
  readonly go: Props["go"];
}) {
  return (
    <li class="code-field" data-state={row.state ?? undefined}>
      <code class="code-field-code">
        {row.lead}
        {row.type.is === "pieces" ? (
          <Pieces pieces={row.type.pieces} graph={graph} go={go} />
        ) : (
          <>
            <span class="code-words">{row.type.words}</span>{" "}
            <span class="tag code-unfinished" title="Written in words, not yet as a type">
              Not yet a type
            </span>
          </>
        )}
        {row.tail}
      </code>
      <span class="code-field-text">
        {row.text}
        {row.state !== null && (
          <span class="tag code-tag" data-kind="state">
            {STATE_WORDS[row.state]}
          </span>
        )}
      </span>
    </li>
  );
}

// A data structure as a declaration in the project's language, its fields as rows of name and
// type in code with what each means beside it.
export function Declaration({ name, fields, style, graph, go }: Props) {
  const { open, close } = declarationOf(name, style.language, fields.length > 0);
  return (
    <div class="code-decl">
      <pre class="code-block">
        <CodeLines lines={[code(open)]} graph={graph} go={go} />
      </pre>
      {fields.length === 0 ? (
        <p class="code-nofields">No fields written yet</p>
      ) : (
        <ul class="code-fields">
          {fields.map((field) => (
            <Row key={field.name} row={fieldRow(field, style.language)} graph={graph} go={go} />
          ))}
        </ul>
      )}
      {close !== null && (
        <pre class="code-block">
          <CodeLines lines={[code(close)]} graph={graph} go={go} />
        </pre>
      )}
    </div>
  );
}
