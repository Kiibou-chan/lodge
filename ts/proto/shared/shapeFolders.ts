// The shape's files gathered into folders: a card for each folder, a line between two cards where
// a name of one uses, takes, or returns a name of the other, and, for a folder that is open, its
// files in rows from user to used with the lines between them.
import { columnsOf, type Line, type ShapeGraph } from "./shapeMap.ts";

export interface FolderFile {
  readonly path: string;
  readonly names: readonly string[];
  // Its row inside an open folder, counted from the top; 0 while the folder is closed.
  readonly row: number;
}
export interface FolderCard {
  // `folder:<path>` for a folder, `file:<path>` for a file directly under the top folder.
  readonly id: string;
  readonly path: string;
  readonly kind: "folder" | "file";
  readonly files: readonly FolderFile[];
  // How many names its files hold.
  readonly names: number;
  // Its row on the map, counted from the top; -1 for a card that stands aside.
  readonly row: number;
  // Whether nothing joins it to the rest of the shape.
  readonly aside: boolean;
  readonly open: boolean;
}
// A line from one end to another: a card, or a file of an open folder (`file:<path>`), or a name at
// the edge of the map where `edge` is set. `count` is how many lines between names it stands for.
export interface FolderLine {
  readonly from: string;
  readonly to: string;
  readonly count: number;
  readonly lines: readonly Line[];
  readonly edge: boolean;
}
export interface FolderMap {
  readonly cards: readonly FolderCard[];
  readonly lines: readonly FolderLine[];
  // The names of other plans and outside the code that a line reaches.
  readonly edge: readonly string[];
}

// The set of open folders after one is selected: opened if it was closed, closed if it was open.
export function toggled(open: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(open);
  if (!next.delete(id)) next.add(id);
  return next;
}

const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

// The directory every file stands in or under; empty where they share none.
function topOf(paths: readonly string[]) {
  const [first, ...rest] = paths.map((path) => dirOf(path).split("/").filter(Boolean));
  if (!first) return "";
  let length = first.length;
  for (const dir of rest) {
    let at = 0;
    while (at < length && at < dir.length && first[at] === dir[at]) at++;
    length = at;
  }
  return first.slice(0, length).join("/");
}

export function folderMap(graph: ShapeGraph, open: ReadonlySet<string>): FolderMap {
  const top = topOf(graph.files.map((file) => file.path));
  const cardOf = (path: string) => {
    const dir = dirOf(path);
    return dir === top || dir === "" ? `file:${path}` : `folder:${dir}`;
  };
  const pathOf = (key: string) => graph.names.get(key)?.path ?? null;
  const own = (key: string) => graph.names.get(key)?.side === "own" && pathOf(key) !== null;
  const isOpen = (card: string) => card.startsWith("folder:") && open.has(card);
  // The end of a line: the file where its folder is open, the card otherwise, or the name at the edge.
  const endOf = (key: string) => {
    const path = pathOf(key);
    if (!own(key) || path === null) return key;
    const card = cardOf(path);
    return isOpen(card) ? `file:${path}` : card;
  };

  const grouped = new Map<string, { from: string; to: string; lines: Line[]; edge: boolean }>();
  for (const line of graph.lines) {
    if (!own(line.from)) continue;
    const from = endOf(line.from);
    const to = endOf(line.to);
    if (from === to) continue;
    const kept = grouped.get(`${from}>${to}`) ?? { from, to, lines: [], edge: !own(line.to) };
    kept.lines.push(line);
    grouped.set(`${from}>${to}`, kept);
  }
  const lines: FolderLine[] = [...grouped.values()].map((each) => ({
    ...each,
    count: each.lines.length,
  }));

  const members = new Map<string, string[]>();
  for (const file of graph.files) {
    const id = cardOf(file.path);
    members.set(id, [...(members.get(id) ?? []), file.path]);
  }
  const cardEdges = graph.lines.flatMap((line): [string, string][] => {
    const from = pathOf(line.from);
    const to = pathOf(line.to);
    return own(line.from) && own(line.to) && from !== null && to !== null
      ? [[cardOf(from), cardOf(to)]]
      : [];
  });
  const rows = columnsOf([...members.keys()], cardEdges);
  const joined = new Set(
    graph.lines.flatMap((line) => {
      const from = pathOf(line.from);
      const to = pathOf(line.to);
      const one = from === null ? null : cardOf(from);
      const two = to === null || !own(line.to) ? null : cardOf(to);
      return one !== null && one !== two ? [one, ...(two === null ? [] : [two])] : [];
    }),
  );

  const filesOf = (id: string): FolderFile[] => {
    const paths = members.get(id) ?? [];
    const inner = graph.lines.flatMap((line): [string, string][] => {
      const from = pathOf(line.from);
      const to = pathOf(line.to);
      return own(line.from) &&
        own(line.to) &&
        from !== null &&
        to !== null &&
        paths.includes(from) &&
        paths.includes(to)
        ? [[from, to]]
        : [];
    });
    const row = isOpen(id) ? columnsOf(paths, inner) : new Map<string, number>();
    return paths
      .map((path) => ({
        path,
        names: graph.files.find((file) => file.path === path)?.names ?? [],
        row: row.get(path) ?? 0,
      }))
      .sort((one, two) => one.row - two.row);
  };
  const cards = [...members.keys()].map((id): FolderCard => {
    const files = filesOf(id);
    const aside = !joined.has(id);
    return {
      id,
      path: id.slice(id.indexOf(":") + 1),
      kind: id.startsWith("file:") ? "file" : "folder",
      files,
      names: files.reduce((sum, file) => sum + file.names.length, 0),
      row: aside ? -1 : (rows.get(id) ?? 0),
      aside,
      open: isOpen(id),
    };
  });
  const level = (card: FolderCard) => (card.aside ? Number.MAX_SAFE_INTEGER : card.row);
  return {
    cards: cards.sort((one, two) => level(one) - level(two)),
    lines,
    edge: [...new Set(lines.filter((line) => line.edge).map((line) => line.to))],
  };
}
