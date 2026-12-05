// A name of a shape of the code as a stub in the project's language: a data structure as an
// interface or data class, a name with a signature as a declaration, any other name as its plain
// name with what it takes, returns, and uses.
import {
  type CodeLine,
  type CodeStyle,
  code,
  comment,
  fieldPieces,
  joined,
  type Language,
  linesText,
  listed,
  type Piece,
  typePieces,
} from "./shapeCode.ts";
import { isData } from "./shapeData.ts";
import type { Field, Signature, ThingKind } from "./shapeTypes.ts";

const fill = (template: string, result: readonly Piece[], failures: readonly Piece[]): Piece[] =>
  template
    .split(/\b([TE])\b/)
    .flatMap((part, at): Piece[] =>
      at % 2 === 0 ? (part === "" ? [] : [part]) : part === "T" ? [...result] : [...failures],
    );

function plainSignature(name: string, signature: Signature): CodeLine[] {
  const params = signature.params.map((param) => [
    `${param.name} (`,
    ...typePieces(param.type, "plain"),
    ")",
  ]);
  const clauses: Piece[][] = [
    params.length === 0 ? ["takes nothing"] : ["takes ", ...listed(params)],
    signature.returns
      ? ["gives back ", ...typePieces(signature.returns, "plain")]
      : ["gives back nothing"],
    ...(signature.fails?.length ? [[`can fail with ${signature.fails.join(" or ")}`]] : []),
    ...(signature.later ? [["its result arrives later"]] : []),
  ];
  return [code(`${name} `, ...listed(clauses))];
}

// A function or class with a signature, as the language writes it. A name with a dot is a method of
// the name before the dot.
function signatureLines(
  name: string,
  kind: ThingKind | null,
  signature: Signature,
  style: CodeStyle,
): CodeLine[] {
  const { language } = style;
  if (language === "plain") return plainSignature(name, signature);
  const params = signature.params.map((param) => [
    language === "kotlin" && kind === "class" ? `val ${param.name}: ` : `${param.name}: `,
    ...typePieces(param.type, language),
  ]);
  if (kind === "class")
    return language === "kotlin"
      ? [code(`class ${name}(`, ...joined(params, ", "), ")")]
      : [
          code(`declare class ${name} {`),
          code("  constructor(", ...joined(params, ", "), ");"),
          code("}"),
        ];
  const failures = signature.fails ?? [];
  const failing = joined(
    failures.map((each) => [each]),
    language === "typescript" ? " | " : ", ",
  );
  const unit = language === "typescript" ? "void" : "Unit";
  let result: Piece[] | null = signature.returns ? typePieces(signature.returns, language) : null;
  if (failures.length > 0) result = fill(style.fails, result ?? [unit], failing);
  const later = /\bT\b/.test(style.later) ? null : style.later;
  if (signature.later && later === null) result = fill(style.later, result ?? [unit], []);
  const notes =
    failures.length > 0 && !/\bE\b/.test(style.fails)
      ? [comment(`// fails with ${failures.join(", ")}`)]
      : [];
  const modifier = signature.later && later !== null ? `${later} ` : "";
  const tail = result === null ? (language === "typescript" ? [": void"] : []) : [": ", ...result];
  const dot = name.lastIndexOf(".");
  const own = name.slice(dot + 1);
  const list = joined(params, ", ");
  if (language === "typescript" && dot >= 0)
    return [
      code(`declare class ${name.slice(0, dot)} {`),
      ...notes.map((note) => ({ ...note, pieces: [`  ${note.pieces.join("")}`] })),
      code(`  ${modifier}${own}(`, ...list, ")", ...tail, ";"),
      code("}"),
    ];
  const line =
    language === "typescript"
      ? code(`${modifier || "declare "}function ${name}(`, ...list, ")", ...tail, ";")
      : code(`${modifier}fun ${name}(`, ...list, ")", ...tail, " = TODO()");
  return [...notes, line];
}

// What a field's comment says: what it means, and a mark where the structure adds or changes it.
const fieldNote = (field: Field) =>
  [field.text, field.state === "new" || field.state === "changed" ? `(${field.state})` : ""]
    .filter((part) => part !== "")
    .join(" ");

function dataLines(name: string, fields: readonly Field[], language: Language): CodeLine[] {
  if (language === "plain") {
    if (fields.length === 0) return [code(`${name} holds nothing yet`)];
    return [
      code(`${name} holds`),
      ...fields.map((field) =>
        field.state === "removed"
          ? code(`  ${field.name} (`, ...fieldPieces(field.type, language), ") is taken out")
          : code(
              `  ${field.name}`,
              ...(field.type === undefined
                ? []
                : [" (", ...fieldPieces(field.type, language), ")"]),
              ...(field.text === "" ? [] : [`: ${field.text}`]),
              ...(field.state === "new" || field.state === "changed" ? [` (${field.state})`] : []),
            ),
      ),
    ];
  }
  const ts = language === "typescript";
  const lines = fields.flatMap((field): CodeLine[] => {
    if (field.state === "removed") return [comment(`  // removed: ${field.name}`)];
    const type = field.type === undefined ? ["unknown"] : fieldPieces(field.type, language);
    const note = fieldNote(field);
    return [
      ...(note === "" ? [] : [comment(`  /** ${note} */`)]),
      ts ? code(`  ${field.name}: `, ...type, ";") : code(`  val ${field.name}: `, ...type, ","),
    ];
  });
  if (ts) return [code(`interface ${name} {`), ...lines, code("}")];
  return lines.length === 0
    ? [code(`class ${name}`)]
    : [code(`data class ${name}(`), ...lines, code(")")];
}

// What a builder is handed for a name with a signature: the signature in plain words, and what
// the session wrote in the project's language where it did.
export function signatureBrief(bare: string, signature: Signature): readonly string[] {
  return [
    ...linesText(plainSignature(bare, signature)),
    ...(signature.written ? [`As written in the project's language: ${signature.written}`] : []),
  ];
}

export interface Stubbed {
  readonly bare: string;
  // The name as the plan wrote it, with its parameters; the bare name where absent.
  readonly name?: string;
  readonly kind: ThingKind | null;
  readonly signature: Signature | null;
  readonly fields: readonly Field[];
  // Where a data structure is kept.
  readonly stored?: string | null;
  // What a name without a signature takes, returns, and uses, as pieces that may link.
  readonly links?: Readonly<Record<"takes" | "returns" | "uses", readonly Piece[]>>;
}

const LINK_WORDS = { takes: "Takes", returns: "Returns", uses: "Uses" } as const;

// What a name without a signature takes, returns, and uses, as the pieces of one line of its doc
// comment; null where it has no such name.
export function refsNote(thing: Stubbed): readonly Piece[] | null {
  const refs = (["takes", "returns", "uses"] as const).flatMap((how): Piece[] => {
    const pieces = thing.links?.[how] ?? [];
    return pieces.length === 0
      ? []
      : [
          `${LINK_WORDS[how]} `,
          ...joined(
            pieces.map((each) => [each]),
            ", ",
          ),
          ". ",
        ];
  });
  return refs.length === 0 || thing.signature || isData(thing)
    ? null
    : [...refs.slice(0, -1), String(refs.at(-1)).trimEnd()];
}

// What stands under a name's doc comment: an interface or data class for a data structure, the
// signature where there is one, else the name as written under a line of what it takes, returns,
// and uses.
export function stubLines(thing: Stubbed, style: CodeStyle): readonly CodeLine[] {
  if (isData(thing))
    return [
      ...(thing.stored ? [comment(`// Stored in ${thing.stored}`)] : []),
      ...dataLines(thing.bare, thing.fields, style.language),
    ];
  if (thing.signature) return signatureLines(thing.bare, thing.kind, thing.signature, style);
  return [code(thing.name ?? thing.bare)];
}
