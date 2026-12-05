// What the code view of a shape writes as documentation: the tags under a name's description, a
// field as a row of name, type, and description, the line that opens a declaration, and what a
// type's name stands for.

import { type CodeStyle, type Language, type Piece, typePieces } from "./shapeCode.ts";
import { isData } from "./shapeData.ts";
import type { Resolved } from "./shapeRefs.ts";
import { refsNote, type Stubbed, stubLines } from "./shapeStub.ts";
import { parseType } from "./shapeTerms.ts";
import type { Field } from "./shapeTypes.ts";

export type DocTag =
  | { readonly kind: "step"; readonly text: string; readonly href: string | null }
  | {
      readonly kind: "lines";
      readonly label: "Contract line" | "Contract lines";
      readonly lines: readonly { readonly line: number; readonly href: string | null }[];
    }
  | { readonly kind: "stored"; readonly text: string };

export interface StepInfo {
  readonly id: string;
  readonly number: number;
  readonly sub: boolean;
  readonly lines: readonly number[];
}

// What the page holds that a tag can link to: the plan's steps, subparts included, by ID, and the
// numbers of the contract's lines.
export interface Anchors {
  readonly steps: ReadonlySet<string>;
  readonly lines: ReadonlySet<number>;
}

// The step that writes a name, the lines of the contract it serves in one tag, and where the name
// is kept; a link only where the page holds its target.
export function docTags(
  step: StepInfo | null,
  stored: string | null,
  anchors: Anchors,
): readonly DocTag[] {
  return [
    ...(step
      ? [
          {
            kind: "step",
            text: `${step.sub ? "Subpart" : "Step"} ${step.number}`,
            href: anchors.steps.has(step.id) ? `#row-${step.id}` : null,
          } as const,
          ...(step.lines.length === 0
            ? []
            : [
                {
                  kind: "lines",
                  label: step.lines.length === 1 ? "Contract line" : "Contract lines",
                  lines: step.lines.map((line) => ({
                    line,
                    href: anchors.lines.has(line) ? `#line-${line}` : null,
                  })),
                } as const,
              ]),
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
  const type = field.type?.trim() ? field.type : undefined;
  const found = type === undefined ? null : parseType(type);
  if (type !== undefined && found !== null && !("term" in found))
    return {
      ...row,
      state,
      lead: language === "plain" ? field.name : `${front}: `,
      type: { is: "words", words: type },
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

const nothing = (pieces: readonly Piece[], resolve: (ref: string) => Resolved) =>
  pieces.some((piece) => typeof piece !== "string" && pieceKind(resolve(piece.link)) === "nothing");

// Whether the code shown for a name holds a type name that names nothing in the shape.
export function namesNothing(
  thing: Stubbed,
  style: CodeStyle,
  resolve: (ref: string) => Resolved,
): boolean {
  const lines = isData(thing)
    ? thing.fields.flatMap((field) => {
        const row = fieldRow(field, style.language);
        return row.type.is === "pieces" ? [row.type.pieces] : [];
      })
    : [...stubLines(thing, style).map((line) => line.pieces), refsNote(thing) ?? []];
  return lines.some((pieces) => nothing(pieces, resolve));
}
