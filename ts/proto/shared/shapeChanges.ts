// What changed in a shape of the code since its go: the things written in anew, those changed, and
// those taken out, by the key the shape's graph gives them.
import type { ShapeFile } from "./planCalls.ts";
import { thingKey } from "./shapeRefs.ts";

export interface ShapeChanges {
  readonly added: ReadonlySet<string>;
  readonly changed: ReadonlySet<string>;
  readonly removed: readonly { readonly path: string; readonly name: string }[];
}

const thingsOf = (files: readonly ShapeFile[]) =>
  new Map(
    files.flatMap((file) =>
      file.things.map((thing) => [thingKey(file.path, thing.name), { path: file.path, thing }]),
    ),
  );

// Null where there was no go, or nothing in the files changed since it.
export function shapeChanges(
  before: readonly ShapeFile[] | null,
  now: readonly ShapeFile[],
): ShapeChanges | null {
  if (!before) return null;
  const was = thingsOf(before);
  const is = thingsOf(now);
  const added = new Set([...is.keys()].filter((key) => !was.has(key)));
  const changed = new Set(
    [...is].flatMap(([key, { thing }]) => {
      const old = was.get(key);
      return old && JSON.stringify(old.thing) !== JSON.stringify(thing) ? [key] : [];
    }),
  );
  const removed = [...was]
    .filter(([key]) => !is.has(key))
    .map(([, { path, thing }]) => ({ path, name: thing.name }));
  return added.size + changed.size + removed.length === 0 ? null : { added, changed, removed };
}
