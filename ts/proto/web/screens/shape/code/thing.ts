import type { Piece } from "../../../../shared/shapeCode.ts";
import type { Name, ShapeGraph } from "../../../../shared/shapeMap.ts";
import { usesOf } from "../../../../shared/shapeMap.ts";
import type { Stubbed } from "../../../../shared/shapeStub.ts";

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

// A name as the stub writers take it, with what it takes, returns, and uses as links.
export function thingOf(graph: ShapeGraph, name: Name): Stubbed {
  const links = { takes: [] as Piece[], returns: [] as Piece[], uses: [] as Piece[] };
  for (const line of usesOf(graph, name.key)) {
    const target = graph.names.get(line.to);
    if (target) links[line.how].push(pieceOf(target));
  }
  return {
    bare: name.bare,
    name: name.name,
    kind: name.kind,
    signature: name.signature,
    fields: name.fields,
    stored: name.stored,
    links,
  };
}
