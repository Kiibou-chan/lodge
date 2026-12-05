// What the code view of a shape writes as documentation: the tags under a name's description, a
// field as a row of name, type, and description, the line that opens a declaration, and what a
// type's name stands for.

import { lineMark } from "./lines.ts";
import { type Language, type Piece, typePieces } from "./shapeCode.ts";
import type { Resolved } from "./shapeRefs.ts";
import { parseType } from "./shapeTerms.ts";
import type { Field } from "./shapeTypes.ts";

export type DocTag =
  | { readonly kind: "step"; readonly text: string; readonly step: string }
  | { readonly kind: "line"; readonly text: string; readonly line: number }
  | { readonly kind: "stored"; readonly text: string };

// The step that writes a name, with the lines of the contract it serves, and where the name is
// kept: one tag each, in that order.
export function docTags(
  step: { readonly id: string; readonly number: number; readonly lines: readonly number[] } | null,
  stored: string | null,
): readonly DocTag[] {
  return [
    ...(step
      ? [
          { kind: "step", text: `Step ${step.number}`, step: step.id } as const,
          ...step.lines.map((line) => ({ kind: "line", text: lineMark(line), line }) as const),
        ]
      : []),
    ...(stored ? [{ kind: "stored", text: `Stored in ${stored}` } as const] : []),
  ];
}

// A field's type: pieces where it is a type, the words where the session wrote something that is
// not yet one.
export type FieldType =
  | { readonly is: "pieces"; readonly pieces: readonly Piece[] }
  | { readonly is: "words"; readonly words: string };

export interface FieldRow {
  readonly name: string;
  readonly state: "new" | "changed" | "removed" | null;
  // What stands before and after the type, as the language writes a field.
  readonly lead: string;
  readonly type: FieldType;
  readonly tail: string;
  readonly text: string;
}

const NO_TYPE = { is: "pieces", pieces: [] } as const;
const UNKNOWN: Readonly<Record<Language, string | null>> = {
  typescript: "unknown",
  kotlin: "Any",
  plain: null,
};

// One field as a row: the part in code, its type, and what it means.
export function fieldRow(field: Field, language: Language): FieldRow {
  const row = { name: field.name, text: field.text };
  if (field.state === "removed")
    return { ...row, state: "removed", lead: field.name, type: NO_TYPE, tail: "" };
  const state = field.state === "new" || field.state === "changed" ? field.state : null;
  const front = language === "kotlin" ? `val ${field.name}` : field.name;
  const found = field.type === undefined ? null : parseType(field.type);
  if (field.type !== undefined && found !== null && !("term" in found))
    return {
      ...row,
      state,
      lead: language === "plain" ? field.name : `${front}: `,
      type: { is: "words", words: field.type },
      tail: "",
    };
  const pieces =
    found !== null && "term" in found
      ? typePieces(found.term, language)
      : UNKNOWN[language] === null
        ? []
        : [UNKNOWN[language]];
  if (pieces.length === 0) return { ...row, state, lead: field.name, type: NO_TYPE, tail: "" };
  return {
    ...row,
    state,
    lead: language === "plain" ? `${field.name} (` : `${front}: `,
    type: { is: "pieces", pieces },
    tail: language === "plain" ? ")" : language === "kotlin" ? "," : ";",
  };
}

// The line that opens the declaration of a data structure, and the one that closes it where it
// has a body; a structure with no fields has no body.
export function declarationOf(
  name: string,
  language: Language,
  fields: boolean,
): { readonly open: string; readonly close: string | null } {
  if (language === "plain") return { open: `${name} holds`, close: null };
  if (language === "kotlin")
    return fields
      ? { open: `data class ${name}(`, close: ")" }
      : { open: `class ${name}`, close: null };
  return fields
    ? { open: `interface ${name} {`, close: "}" }
    : { open: `interface ${name}`, close: null };
}

// What a type's name stands for in this shape: a thing of it, of another plan's shape, a thing
// outside the code, or nothing.
export function pieceKind(found: Resolved): "own" | "other" | "outside" | "nothing" {
  return "target" in found ? found.target.side : "nothing";
}
