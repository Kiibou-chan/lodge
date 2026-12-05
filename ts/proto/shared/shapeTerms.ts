// The types a shape of the code writes, as terms: the plain words sessions write ("text",
// "list of Seed", "map of text to Seed", "id of Seed", "date, or none") parsed by a strict grammar,
// so that a signature can be written in any language afterwards.
//
// type  = base [", or none"]
// base  = "text" | "number" | "yes or no" | "date" | name
//       | "list of" base | "map of" base "to" base | "id of" name
// name  = a letter or underscore, then letters, digits, and _ . / : -
//
// A "maybe" covers everything before its ", or none", so "list of Seed, or none" is a list that
// may be missing, never a list of things that may be missing.
export type Term =
  | { readonly is: "text" | "number" | "flag" | "date" }
  | { readonly is: "named"; readonly name: string }
  | { readonly is: "list"; readonly of: Term }
  | { readonly is: "map"; readonly key: Term; readonly value: Term }
  | { readonly is: "maybe"; readonly of: Term }
  | { readonly is: "id"; readonly of: string };

export type Parsed = { readonly term: Term } | { readonly refused: string };

const NAME = /^[A-Za-z_][\w./:-]*$/;
const RESERVED = new Set(["list", "map", "id", "none", "or", "to", "of", "yes", "no"]);
const PRIMITIVES: Readonly<Record<string, Term>> = {
  text: { is: "text" },
  number: { is: "number" },
  "yes or no": { is: "flag" },
  date: { is: "date" },
  // The words of programming languages for the same types.
  string: { is: "text" },
  int: { is: "number" },
  integer: { is: "number" },
  float: { is: "number" },
  double: { is: "number" },
  bool: { is: "flag" },
  boolean: { is: "flag" },
};
const GRAMMAR =
  "write a type as one of: text, number, yes or no, date, the name of a data thing, list of Seed, map of text to Seed, id of Seed. Any of these may be followed by “, or none”";

const refuse = (refused: string): Parsed => ({ refused });
const isName = (text: string) => NAME.test(text) && !RESERVED.has(text);

function baseOf(given: string): Parsed {
  const text = given.trim();
  const primitive = Object.hasOwn(PRIMITIVES, text) ? PRIMITIVES[text] : undefined;
  if (primitive) return { term: primitive };
  if (text === "list of" || text === "list of ")
    return refuse("“list of” needs a type after it, such as “list of Seed”");
  if (text.startsWith("list of ")) {
    const inner = baseOf(text.slice("list of ".length));
    return "term" in inner ? { term: { is: "list", of: inner.term } } : inner;
  }
  if (text === "id of")
    return refuse("“id of” needs the name of a type after it, such as “id of Seed”");
  if (text.startsWith("id of ")) {
    const name = text.slice("id of ".length).trim();
    return isName(name)
      ? { term: { is: "id", of: name } }
      : refuse(`“id of” takes the name of a type, not “${name}”`);
  }
  if (text === "map of" || text.startsWith("map of ")) {
    const rest = text.slice("map of".length).trim();
    const at = rest.indexOf(" to ");
    if (at < 0)
      return rest.endsWith(" to")
        ? refuse(`“${text}” needs a value type after “to”`)
        : refuse(`“${text}” needs “to” and a value type: write “map of text to Seed”`);
    const key = baseOf(rest.slice(0, at));
    if (!("term" in key)) return key;
    const value = baseOf(rest.slice(at + " to ".length));
    return "term" in value ? { term: { is: "map", key: key.term, value: value.term } } : value;
  }
  if (isName(text)) return { term: { is: "named", name: text } };
  return refuse(`“${text}” is not a type: ${GRAMMAR}`);
}

// Parses one type written in plain words; the refusal names the part that does not parse.
export function parseType(given: string): Parsed {
  const text = given.trim();
  if (text === "") return refuse("the type is empty: write one, such as “text” or “list of Seed”");
  const maybe = /^(.*?),\s*or none$/.exec(text);
  if (maybe) {
    const inner = (maybe[1] ?? "").trim();
    if (/,\s*or none$/.test(inner)) return refuse(`“${text}” says “, or none” twice`);
    const base = baseOf(inner);
    return "term" in base ? { term: { is: "maybe", of: base.term } } : base;
  }
  if (text.endsWith(","))
    return refuse(`“${text}” ends with a comma: write “${text.slice(0, -1)}, or none”`);
  if (/ or none$/.test(text))
    return refuse(`“${text}” is not a type: write “${text.replace(/ or none$/, ", or none")}”`);
  return baseOf(text);
}

// The names of the named types a term mentions, in the order they stand, once each.
export function termNames(term: Term): readonly string[] {
  switch (term.is) {
    case "named":
      return [term.name];
    case "id":
      return [term.of];
    case "list":
    case "maybe":
      return termNames(term.of);
    case "map":
      return [...new Set([...termNames(term.key), ...termNames(term.value)])];
    default:
      return [];
  }
}
