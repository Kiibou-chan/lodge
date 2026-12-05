import type { SignatureKind } from "../../../shared/shapeShared.ts";
import type { ThingKind } from "../../../shared/shapeTypes.ts";
import { count } from "../../parts/count.ts";

// What each kind of thing is called, singular and plural; a thing the shape does not give a kind
// is a name.
const WORDS: Readonly<Record<ThingKind | "none", readonly [string, string]>> = {
  function: ["function", "functions"],
  class: ["class", "classes"],
  data: ["data structure", "data structures"],
  screen: ["screen", "screens"],
  table: ["table", "tables"],
  test: ["test", "tests"],
  other: ["thing", "things"],
  none: ["name", "names"],
};
const wordOf = (thing: ThingKind | null) => WORDS[thing ?? "none"];

// What a line of many findings about signatures says: the things counted by their kind, or as names
// with the count of each kind after them where the kinds differ.
export function signatureLine(kind: SignatureKind, things: readonly (ThingKind | null)[]): string {
  const kinds = [...new Set(things)];
  const [one, many] = kinds.length === 1 ? wordOf(kinds[0] ?? null) : WORDS.none;
  const subject = count(things.length, one, many);
  const split =
    kinds.length > 1
      ? ` (${kinds
          .map((each) => {
            const [single, plural] = wordOf(each);
            return count(things.filter((thing) => thing === each).length, single, plural);
          })
          .join(", ")})`
      : "";
  switch (kind) {
    case "missing":
      return `${subject} used by another step or plan${split} have no signature. Add their parameters, result, and failures.`;
    case "unneeded":
      return `${subject} that no other step or plan uses${split} have a signature they do not need: remove the signatures.`;
    case "other-plan":
      return `${subject} of other plans' shapes${split} have no signature yet: ask for them in those plans.`;
    case "type-twice":
      return `${count(things.length, "signature")} use a type name that belongs to more than one thing: write each as path:name.`;
    case "type-none":
      return `${count(things.length, "signature")} use a type that is no name of this shape, of another plan's shape, or outside the code: fix the spelling, or add it to outside.`;
  }
}
