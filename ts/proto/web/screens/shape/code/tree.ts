// The files of a shape of the code as a tree of folders, for the list at the left of the code.
export interface TreeFile {
  readonly kind: "file";
  readonly name: string;
  readonly path: string;
  readonly state: "new" | "changed";
}
export interface TreeFolder {
  readonly kind: "folder";
  readonly name: string;
  readonly path: string;
  // New where every file under it is new.
  readonly state: "new" | "changed";
  readonly children: readonly TreeNode[];
}
export type TreeNode = TreeFile | TreeFolder;

interface Entry {
  readonly path: string;
  readonly state: "new" | "changed";
}

const byName = (one: TreeNode, two: TreeNode) => one.name.localeCompare(two.name);

function nodesOf(entries: readonly Entry[], depth: number, parent: string): TreeNode[] {
  const folders = new Map<string, Entry[]>();
  const files: TreeFile[] = [];
  for (const entry of entries) {
    const parts = entry.path.split("/");
    const name = parts[depth] ?? entry.path;
    if (parts.length - 1 === depth)
      files.push({ kind: "file", name, path: entry.path, state: entry.state });
    else folders.set(name, [...(folders.get(name) ?? []), entry]);
  }
  const made = [...folders].map(([name, inside]): TreeFolder => {
    const path = parent === "" ? name : `${parent}/${name}`;
    return {
      kind: "folder",
      name,
      path,
      state: inside.every((entry) => entry.state === "new") ? "new" : "changed",
      children: nodesOf(inside, depth + 1, path),
    };
  });
  return [...made.sort(byName), ...files.sort(byName)];
}

export const fileTree = (entries: readonly Entry[]): readonly TreeNode[] => nodesOf(entries, 0, "");
