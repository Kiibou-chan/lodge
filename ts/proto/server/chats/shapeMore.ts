// What a session's shape of the code says beyond its files' paths and things' names: what each
// thing is and uses, the things outside the code, and the entries. Each part is optional; a
// reference that names nothing is refused with what to give instead.
import type { ShapeFile } from "../../shared/planCalls.ts";
import type { Plan } from "../../shared/plans.ts";
import { resolverOf } from "../../shared/shapeRefs.ts";
import {
  ENTRY_HOWS,
  type EntryHow,
  FIELD_STATES,
  type Field,
  type FieldState,
  type Outside,
  type ShapeEntry,
  type ShapeThing,
  THING_KINDS,
  THING_STATES,
  type ThingKind,
  type ThingState,
} from "../../shared/shapeTypes.ts";
import { signatureOf } from "./shapeSignature.ts";

type Body = Readonly<Record<string, unknown>>;

const listOf = (from: Body, name: string, of: string): readonly Body[] => {
  const value = from[name] ?? [];
  if (!Array.isArray(value) || value.some((each) => typeof each !== "object" || each === null))
    throw new Error(`${of} takes "${name}" as a list`);
  return value as Body[];
};
const textsOf = (from: Body, name: string, of: string): readonly string[] | undefined => {
  const value = from[name];
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((each) => typeof each !== "string"))
    throw new Error(`${of} takes "${name}" as a list of names`);
  return value as string[];
};
const textOf = (from: Body, name: string, of: string): string => {
  const value = from[name];
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`${of} needs "${name}" as text`);
  return value.trim();
};
const oneOf = <T extends string>(
  value: unknown,
  all: readonly T[],
  what: string,
): T | undefined => {
  if (value === undefined) return undefined;
  if (!all.includes(value as T)) throw new Error(`${what} is one of ${all.join(", ")}`);
  return value as T;
};

function fieldsOf(thing: Body, of: string): readonly Field[] | undefined {
  if (thing["fields"] === undefined) return undefined;
  return listOf(thing, "fields", of).map((field) => {
    const name = textOf(field, "name", `a field of ${of}`);
    const type = field["type"];
    const state = oneOf<FieldState>(field["state"], FIELD_STATES, `"state" of the field ${name}`);
    return {
      name,
      ...(typeof type === "string" && type.trim() !== "" ? { type: type.trim() } : {}),
      text: typeof field["text"] === "string" ? field["text"].trim() : "",
      ...(state ? { state } : {}),
    };
  });
}

function thingMore(raw: Body, thing: ShapeThing): ShapeThing {
  const of = `the thing “${thing.name}”`;
  const kind = oneOf<ThingKind>(raw["kind"], THING_KINDS, `"kind" of ${of}`);
  const state = oneOf<ThingState>(raw["state"], THING_STATES, `"state" of ${of}`);
  const uses = textsOf(raw, "uses", of);
  const takes = textsOf(raw, "takes", of);
  const returns = textsOf(raw, "returns", of);
  const fields = fieldsOf(raw, of);
  const stored = raw["stored"];
  const signature =
    raw["signature"] === undefined ? undefined : signatureOf(raw["signature"], thing.name);
  return {
    ...thing,
    ...(kind ? { kind } : {}),
    ...(state ? { state } : {}),
    ...(uses ? { uses } : {}),
    ...(takes ? { takes } : {}),
    ...(returns ? { returns } : {}),
    ...(fields ? { fields } : {}),
    ...(signature ? { signature } : {}),
    ...(typeof stored === "string" && stored.trim() !== "" ? { stored: stored.trim() } : {}),
  };
}

function entriesOf(body: Body, plan: Plan): readonly ShapeEntry[] {
  const count = plan.contract.lines.length;
  return listOf(body, "entries", "shape").map((raw) => {
    const name = textOf(raw, "name", "an entry");
    const how = oneOf<EntryHow>(raw["how"], ENTRY_HOWS, `"how" of the entry “${name}”`);
    if (!how) throw new Error(`the entry “${name}” needs "how": one of ${ENTRY_HOWS.join(", ")}`);
    const lines = raw["lines"];
    if (
      lines !== undefined &&
      (!Array.isArray(lines) ||
        lines.some((line) => !Number.isInteger(line) || line < 1 || line > count))
    )
      throw new Error(
        `"lines" of the entry “${name}” are numbers of lines of the contract, from 1 to ${count}`,
      );
    return {
      name,
      how,
      uses: textsOf(raw, "uses", `the entry “${name}”`) ?? [],
      ...(lines ? { lines: lines as number[] } : {}),
    };
  });
}

// The files with what their things say beyond name and text, and the shape's outside things and
// entries; refuses a reference that names nothing.
export function shapeMore(
  body: Body,
  files: readonly ShapeFile[],
  plan: Plan,
  plans: readonly Plan[],
) {
  const rawFiles = listOf(body, "files", "shape");
  const more = files.map((file, at) => {
    const rawThings = listOf(rawFiles[at] ?? {}, "things", "a file of a shape");
    return {
      ...file,
      things: file.things.map((thing, index) => thingMore(rawThings[index] ?? {}, thing)),
    };
  });
  const outside = listOf(body, "outside", "shape").map(
    (raw): Outside => ({
      name: textOf(raw, "name", "an outside thing"),
      text: typeof raw["text"] === "string" ? raw["text"].trim() : "",
    }),
  );
  const entries = entriesOf(body, plan);
  const resolve = resolverOf(
    more,
    outside,
    plans
      .filter((each) => each.of !== plan.of && each.shape.files.length > 0)
      .map((each) => ({ of: each.of, files: each.shape.files })),
  );
  const refs = [
    ...more.flatMap((file) =>
      file.things.flatMap((thing) => [
        ...(thing.uses ?? []),
        ...(thing.takes ?? []),
        ...(thing.returns ?? []),
      ]),
    ),
    ...entries.flatMap((entry) => entry.uses),
  ];
  for (const ref of refs) {
    const found = resolve(ref);
    if ("refused" in found) throw new Error(found.refused);
  }
  return {
    files: more,
    ...(outside.length > 0 ? { outside } : {}),
    ...(entries.length > 0 ? { entries } : {}),
  };
}
