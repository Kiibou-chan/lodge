// What a reference in a shape of the code names: a thing of the same shape, a thing of another
// plan's shape, or a thing outside the code. The server refuses a reference that names nothing,
// and the page draws a line for each one that names something.
import type { ShapeFile } from "./planCalls.ts";
import type { Outside } from "./shapeTypes.ts";

export type Target =
  | { readonly side: "own"; readonly key: string; readonly path: string; readonly name: string }
  | {
      readonly side: "other";
      readonly key: string;
      // The plan whose shape holds it.
      readonly plan: string;
      readonly path: string;
      readonly name: string;
    }
  | { readonly side: "outside"; readonly key: string; readonly name: string };
export type Resolved = { readonly target: Target } | { readonly refused: string };

// The shape of another plan, as far as references into it need it.
export interface OtherShape {
  readonly of: string;
  readonly files: readonly ShapeFile[];
}

// A thing's name without its arguments or type: "addSeed(seed: Seed): Seed" is "addSeed".
export const bareName = (name: string): string => name.trim().split(/[\s(<:]/, 1)[0] ?? name;

export const thingKey = (path: string, name: string) => `${path}:${name}`;
const otherKey = (plan: string, path: string, name: string) => `${plan}:${path}:${name}`;
export const outsideKey = (name: string) => `outside:${name}`;

const named = (ref: string, name: string) => ref === name || ref === bareName(name);
const inFiles = (files: readonly ShapeFile[], test: (path: string, name: string) => boolean) =>
  files.flatMap((file) =>
    file.things.filter((thing) => test(file.path, thing.name)).map((thing) => ({ file, thing })),
  );
const listed = (found: readonly { file: ShapeFile; thing: { name: string } }[]) =>
  found.map(({ file, thing }) => `${file.path}:${bareName(thing.name)}`).join(", ");

// The resolver of references for one shape.
export function resolverOf(
  files: readonly ShapeFile[],
  outside: readonly Outside[],
  others: readonly OtherShape[],
): (ref: string) => Resolved {
  return (given) => {
    const ref = given.trim();
    const bare = inFiles(files, (_path, name) => named(ref, name));
    const only = bare[0];
    if (bare.length === 1 && only)
      return {
        target: {
          side: "own",
          key: thingKey(only.file.path, only.thing.name),
          path: only.file.path,
          name: only.thing.name,
        },
      };
    if (bare.length > 1)
      return {
        refused: `“${ref}” is the name of ${bare.length} things: name one as path:name, one of ${listed(bare)}`,
      };
    if (outside.some((each) => each.name === ref))
      return { target: { side: "outside", key: outsideKey(ref), name: ref } };
    const cut = ref.indexOf(":");
    if (cut > 0) {
      const head = ref.slice(0, cut);
      const rest = ref.slice(cut + 1);
      const other = others.find((each) => each.of === head);
      if (other) return inOther(other, ref, rest);
      const at = files.find((file) => file.path === head);
      const hit = at?.things.find((thing) => named(rest, thing.name));
      if (at && hit)
        return {
          target: { side: "own", key: thingKey(at.path, hit.name), path: at.path, name: hit.name },
        };
      if (at)
        return {
          refused: `${head} has no thing named “${rest}”: its things are ${at.things.map((thing) => bareName(thing.name)).join(", ")}`,
        };
    }
    return {
      refused: `“${ref}” names nothing: give the name of a thing of this shape (as path:name where two share it), the name of something in "outside", or <plan ID>:path:name for a thing of another plan's shape`,
    };
  };
}

// How a field's type names another thing: it holds one, a list of them, or the ID of one.
export type Holds = "one" | "list" | "id";
// The thing a field's type names, where it names one, with the reference as the type writes it: "Seed", "Seed, or none", "list of Seed",
// "id of Seed". Any other type is plain text.
export function typeOf(
  type: string | undefined,
  resolve: (ref: string) => Resolved,
): { readonly how: Holds; readonly target: Target; readonly ref: string } | null {
  if (type === undefined) return null;
  const text = type.trim();
  const id = /^ids? of (.+)$/i.exec(text);
  const list = /^(?:a )?(?:list|set) of (.+)$/i.exec(text);
  const how: Holds = id ? "id" : list ? "list" : "one";
  const ref = (id?.[1] ?? list?.[1] ?? text).split(",")[0]?.trim() ?? "";
  if (ref === "") return null;
  const found = resolve(ref);
  return "target" in found ? { how, target: found.target, ref } : null;
}

function inOther(other: OtherShape, ref: string, rest: string): Resolved {
  const cut = rest.indexOf(":");
  const path = rest.slice(0, cut);
  const name = rest.slice(cut + 1);
  const file = cut > 0 ? other.files.find((each) => each.path === path) : undefined;
  const thing = file?.things.find((each) => named(name, each.name));
  if (file && thing)
    return {
      target: {
        side: "other",
        key: otherKey(other.of, file.path, thing.name),
        plan: other.of,
        path: file.path,
        name: thing.name,
      },
    };
  return {
    refused: `“${ref}” names nothing in the shape of ${other.of}: give ${other.of}:path:name with one of ${other.files
      .flatMap((each) => each.things.map((one) => `${each.path}:${bareName(one.name)}`))
      .join(", ")}`,
  };
}
