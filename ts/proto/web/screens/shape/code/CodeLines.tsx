import type { CodeLine, Piece } from "../../../../shared/shapeCode.ts";
import { useShape } from "../context.ts";

interface Props {
  readonly lines: readonly CodeLine[];
  // Opens the file that defines a name and shows it.
  readonly go: (key: string) => void;
}

function Linked({ piece, go }: { readonly piece: Piece; readonly go: Props["go"] }) {
  const { graph } = useShape();
  if (typeof piece === "string") return <>{piece}</>;
  const found = graph.resolve(piece.link);
  if (!("target" in found) || found.target.side === "outside") return <>{piece.text}</>;
  const target = found.target;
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

// Lines of code or of comment, with each type name that the shape defines as a link to where.
export function CodeLines({ lines, go }: Props) {
  return (
    <>
      {lines.map((line, at) => (
        <span key={at} class="code-line" data-comment={line.comment || undefined}>
          {line.pieces.map((piece, index) => (
            <Linked key={index} piece={piece} go={go} />
          ))}
          {"\n"}
        </span>
      ))}
    </>
  );
}
