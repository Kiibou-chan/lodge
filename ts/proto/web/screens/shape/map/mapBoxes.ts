// The map of a shape as boxes and lines to lay out: a box for each file with a row for each name,
// or one box for each file where the shape is large, and a box for each name at the edge.
import type { Line, ShapeGraph } from "../../../../shared/shapeMap.ts";
import type { Box, End, Link } from "../boxes/layout.ts";

// Above this many files or names, files fold to one box each until opened.
const FOLD_FILES = 10;
const FOLD_NAMES = 40;

export const HEAD = 28;
export const ROW = 22;
// The head of a folded file or of a name at the edge has a second line.
export const TALL_HEAD = 42;
const CHAR = 7.2;

export const fileBox = (path: string) => `file:${path}`;
export const edgeBox = (key: string) => `edge:${key}`;

export interface MapLink extends Link {
  // The lines it stands for: one, or every line between two folded files.
  readonly lines: readonly Line[];
}

export const folds = (graph: ShapeGraph) =>
  graph.files.length > FOLD_FILES ||
  graph.files.reduce((sum, file) => sum + file.names.length, 0) > FOLD_NAMES;

// A box is 150 to 300 wide for its names, and wider where a file's path needs it, so that no path
// is cut.
const widthFor = (texts: readonly string[], path = "") =>
  Math.round(
    Math.max(
      Math.min(300, Math.max(150, Math.max(...texts.map((text) => text.length)) * CHAR + 48)),
      path.length * CHAR + 48,
    ),
  );

// A line to a hub is drawn only while the hub or the name it comes from is picked. It is laid out
// all the same, so that picking moves nothing.
export const hidden = (graph: ShapeGraph, line: Line, picked: string | null) =>
  graph.hubs.has(line.to) && picked !== line.to && picked !== line.from;

// The names at the edge that a line of the map reaches; one that only a field's type names is left
// to the data view.
export const edgeNames = (graph: ShapeGraph) =>
  graph.edge.filter((key) => graph.lines.some((line) => line.to === key || line.from === key));

export function mapBoxes(
  graph: ShapeGraph,
  open: ReadonlySet<string>,
): { readonly boxes: readonly Box[]; readonly links: readonly MapLink[] } {
  const folded = folds(graph);
  const shut = (path: string) => folded && !open.has(path);
  const boxes: Box[] = graph.files.map((file) => {
    const bares = file.names.map((key) => graph.names.get(key)?.bare ?? "");
    return {
      id: fileBox(file.path),
      width: widthFor(
        bares.map((bare) => `${bare} Used by 10`),
        file.path,
      ),
      head: shut(file.path) ? TALL_HEAD : HEAD,
      rows: shut(file.path) ? [] : file.names.map(() => ROW),
      column: file.column,
    };
  });
  const last = Math.max(0, ...graph.files.map((file) => file.column)) + 1;
  for (const key of edgeNames(graph)) {
    const name = graph.names.get(key);
    boxes.push({
      id: edgeBox(key),
      width: widthFor([name?.bare ?? "", `From ${name?.planName ?? ""}, not built`]),
      head: TALL_HEAD,
      rows: [],
      column: last,
    });
  }
  const endOf = (key: string): End => {
    const name = graph.names.get(key);
    if (name?.side !== "own" || name.path === null) return { box: edgeBox(key), row: null };
    const file = graph.files.find((each) => each.path === name.path);
    return shut(name.path)
      ? { box: fileBox(name.path), row: null }
      : { box: fileBox(name.path), row: file?.names.indexOf(key) ?? null };
  };
  const links = new Map<string, { from: End; to: End; lines: Line[] }>();
  for (const line of graph.lines) {
    const from = endOf(line.from);
    const to = endOf(line.to);
    const id = from.row === null && to.row === null ? `${from.box}>${to.box}` : line.key;
    if (from.row === null && to.row === null && from.box === to.box) continue;
    const kept = links.get(id) ?? { from, to, lines: [] };
    kept.lines.push(line);
    links.set(id, kept);
  }
  return { boxes, links: [...links].map(([id, link]) => ({ id, ...link })) };
}
