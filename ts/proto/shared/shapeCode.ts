// What a project's language writes of a shape of the code: its settings, the pieces of a line, and
// types and doc comments in TypeScript, Kotlin, or plain words. Each project says how its language
// writes failure and values that arrive later, as templates with T for the result and E for the
// failures.
import { parseType, type Term } from "./shapeTerms.ts";

export type Language = "typescript" | "kotlin" | "plain";
export const LANGUAGES: readonly Language[] = ["typescript", "kotlin", "plain"];
export const LANGUAGE_WORDS: Readonly<Record<Language, string>> = {
  typescript: "TypeScript",
  kotlin: "Kotlin",
  plain: "Plain words",
};

// The keys of the settings that choose the language and its two templates, for all projects and
// for one project.
export const LANGUAGE_KEY = "code.language";
export const FAILS_KEY = "code.fails";
export const LATER_KEY = "code.later";

// The templates for a failing result and for a result that arrives later. Where a template has a
// T, the result stands in its place; where a later template has none, it is a word put before the
// function, such as `suspend`.
export interface CodeStyle {
  readonly language: Language;
  readonly fails: string;
  readonly later: string;
}
const DEFAULTS: Readonly<Record<Language, { readonly fails: string; readonly later: string }>> = {
  typescript: { fails: "Result<T, E>", later: "Promise<T>" },
  kotlin: { fails: "Result<T>", later: "suspend" },
  plain: { fails: "", later: "" },
};

// The style a project's settings give; a value that is missing or unknown is the language's own.
export function codeStyle(
  language: string | null,
  fails: string | null,
  later: string | null,
): CodeStyle {
  const chosen = LANGUAGES.find((each) => each === language) ?? "typescript";
  return {
    language: chosen,
    fails: fails?.trim() || DEFAULTS[chosen].fails,
    later: later?.trim() || DEFAULTS[chosen].later,
  };
}

// Why a template cannot be used, or null: a failure template says where the result goes.
export function templateRefusal(which: "fails" | "later", text: string): string | null {
  const template = text.trim();
  if (template === "") return "The template is empty. Write one, such as Result<T, E>.";
  if (which === "fails" && !/\bT\b/.test(template))
    return `“${template}” has no T. Write where the result goes, such as Result<T, E>.`;
  return null;
}

// A piece of a line: plain text, or the name of a type that links to where it is defined.
export type Piece = string | { readonly link: string; readonly text: string };
export interface CodeLine {
  readonly comment: boolean;
  readonly pieces: readonly Piece[];
}
export const code = (...pieces: Piece[]): CodeLine => ({ comment: false, pieces });
export const comment = (text: string): CodeLine => ({ comment: true, pieces: [text] });

export const linesText = (lines: readonly CodeLine[]): string[] =>
  lines.map((line) =>
    line.pieces.map((piece) => (typeof piece === "string" ? piece : piece.text)).join(""),
  );

// The doc comment of a name: what it is for and where the plan puts it.
export function docLines(
  text: string,
  tag: string,
  language: Language,
  notes: readonly (readonly Piece[])[] = [],
): readonly CodeLine[] {
  const parts: (readonly Piece[])[] = [text, tag]
    .filter((each) => each !== "")
    .map((each) => [each]);
  const lead = language === "plain" ? "// " : " * ";
  const lines = [...parts, ...notes].map(
    (pieces): CodeLine => ({ comment: true, pieces: [lead, ...pieces] }),
  );
  return language === "plain" ? lines : [comment("/**"), ...lines, comment(" */")];
}

export const bareOf = (name: string) => name.slice(name.lastIndexOf(":") + 1);
const named = (name: string): Piece => ({ link: name, text: bareOf(name) });

const WORDS: Readonly<
  Record<Language, Readonly<Record<"text" | "number" | "flag" | "date", string>>>
> = {
  typescript: { text: "string", number: "number", flag: "boolean", date: "Date" },
  kotlin: { text: "String", number: "Double", flag: "Boolean", date: "LocalDate" },
  plain: { text: "text", number: "number", flag: "yes or no", date: "date" },
};

// A type in a language: `list of T` is `T[]` or `List<T>`, `T, or none` is `T | null` or `T?`,
// `id of T` is `TId`.
export function typePieces(term: Term, language: Language): Piece[] {
  const words = WORDS[language];
  switch (term.is) {
    case "text":
    case "number":
    case "flag":
    case "date":
      return [words[term.is]];
    case "named":
      return [named(term.name)];
    case "id":
      return language === "plain"
        ? ["id of ", named(term.of)]
        : [{ link: term.of, text: `${bareOf(term.of)}Id` }];
    case "list":
      return language === "typescript"
        ? [...typePieces(term.of, language), "[]"]
        : language === "kotlin"
          ? ["List<", ...typePieces(term.of, language), ">"]
          : ["list of ", ...typePieces(term.of, language)];
    case "map":
      return language === "plain"
        ? [
            "map of ",
            ...typePieces(term.key, language),
            " to ",
            ...typePieces(term.value, language),
          ]
        : [
            "Map<",
            ...typePieces(term.key, language),
            ", ",
            ...typePieces(term.value, language),
            ">",
          ];
    case "maybe":
      return language === "typescript"
        ? [...typePieces(term.of, language), " | null"]
        : language === "kotlin"
          ? [...typePieces(term.of, language), "?"]
          : [...typePieces(term.of, language), ", or none"];
  }
}

// A field's type as written: parsed where it parses; else the words as they stand, marked as words
// so that they do not read as code.
export function fieldPieces(type: string | undefined, language: Language): Piece[] {
  if (type === undefined) return [];
  const found = parseType(type);
  if ("term" in found) return typePieces(found.term, language);
  return language === "plain"
    ? [type]
    : [`${language === "kotlin" ? "Any" : "unknown"} /* ${type.replaceAll("*/", "* /")} */`];
}

export const joined = (items: readonly (readonly Piece[])[], between: string): Piece[] =>
  items.flatMap((item, at) => (at === 0 ? [...item] : [between, ...item]));
// Items in a sentence: "a", "a and b", "a, b, and c".
export const listed = (items: readonly (readonly Piece[])[]): Piece[] =>
  items.flatMap((item, at): Piece[] =>
    at === 0
      ? [...item]
      : [items.length === 2 ? " and " : at === items.length - 1 ? ", and " : ", ", ...item],
  );
