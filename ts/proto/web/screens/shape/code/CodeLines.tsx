import type { CodeLine, Piece } from "../../../../shared/shapeCode.ts";
import { pieceKind } from "../../../../shared/shapeDoc.ts";
import type { ShapeGraph } from "../../../../shared/shapeMap.ts";

// What a type name needs to say where it points.
export type Graph = Pick<ShapeGraph, "resolve" | "names">;

interface Props {
  readonly lines: readonly CodeLine[];
  readonly graph: Graph;
  // Opens the file that defines a name and shows it.
  readonly go: (key: string) => void;
}

function Linked({
  piece,
  graph,
  go,
}: {
  readonly piece: Piece;
  readonly graph: Graph;
  readonly go: Props["go"];
}) {
  if (typeof piece === "string") return <>{piece}</>;
  const found = graph.resolve(piece.link);
  const kind = pieceKind(found);
  if (kind === "nothing")
    return (
      <span class="code-type" data-nothing title="Names nothing in this shape">
        {piece.text}
      </span>
    );
  if (!("target" in found)) return <>{piece.text}</>;
  const target = found.target;
  if (target.side === "outside")
    return (
      <span class="code-type" title="Outside the code of this plan">
        {piece.text}
      </span>
    );
  if (target.side === "other")
    return (
      <span
        class="code-type"
        title={`From the shape of ${graph.names.get(target.key)?.planName ?? target.plan}`}
      >
        {piece.text}
      </span>
    );
  return (
    <button
      type="button"
      class="code-type"
      data-link
      title={`Show ${piece.text} in ${target.path}`}
      onClick={() => go(target.key)}
    >
      {piece.text}
    </button>
  );
}

// Pieces of a line, with each type name that the shape defines as a link to where, and each that
// names nothing marked.
export function Pieces({
  pieces,
  graph,
  go,
}: {
  readonly pieces: readonly Piece[];
  readonly graph: Graph;
  readonly go: Props["go"];
}) {
  return (
    <>
      {pieces.map((piece, index) => (
        <Linked key={index} piece={piece} graph={graph} go={go} />
      ))}
    </>
  );
}

// Lines of code or of comment.
export function CodeLines({ lines, graph, go }: Props) {
  return (
    <>
      {lines.map((line, at) => (
        <span key={at} class="code-line" data-comment={line.comment || undefined}>
          <Pieces pieces={line.pieces} graph={graph} go={go} />
          {"\n"}
        </span>
      ))}
    </>
  );
}
