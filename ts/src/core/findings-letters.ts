import { casefold } from "./text.ts";
import type { Severity } from "./workflow.ts";

// Letters a page draws like a Latin letter, after NFKD and case folding.
const CONFUSABLES: Readonly<Record<string, string>> = {
  а: "a",
  в: "b",
  е: "e",
  ё: "e",
  і: "i",
  ї: "i",
  ј: "j",
  к: "k",
  м: "m",
  н: "h",
  о: "o",
  р: "p",
  с: "c",
  т: "t",
  у: "y",
  х: "x",
  ѕ: "s",
  ԁ: "d",
  ԛ: "q",
  ԝ: "w",
  ӏ: "l",
  ɡ: "g",
  α: "a",
  β: "b",
  ε: "e",
  η: "h",
  ι: "i",
  κ: "k",
  μ: "m",
  ν: "n",
  ο: "o",
  ρ: "p",
  τ: "t",
  υ: "y",
  χ: "x",
  ζ: "z",
  ı: "i",
  ɪ: "i",
  ʙ: "b",
  ᴄ: "c",
  ᴅ: "d",
  ᴇ: "e",
  ɢ: "g",
  ʜ: "h",
  ᴊ: "j",
  ᴋ: "k",
  ʟ: "l",
  ᴍ: "m",
  ɴ: "n",
  ᴏ: "o",
  ᴘ: "p",
  ʀ: "r",
  ꜱ: "s",
  ᴛ: "t",
  ᴜ: "u",
  ᴠ: "v",
  ᴡ: "w",
  ʏ: "y",
  ᴢ: "z",
};
const NAMED_REFERENCES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  shy: "",
  zwj: "",
  zwnj: "",
};
const REFERENCE = /&(?:#([0-9]{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{0,31}));/gu;
const LOOKS_LIKE = /(?<![\p{L}\p{N}])(?:block|critical|major|important|minor|nit|sever)/u;
const LOOKS_LIKE_ASCII = /(?<![\p{L}\p{N}])(?:biock|criticai|major|important|minor|nit|sever)/u;
const ASCII_LOOK_ALIKE = /rn|vv|[l1|0]/gu;
const EMPHASIS = /[*_`~\\]/gu;
const TAG = /<[^<>]*>/gu;
const LINK_TARGET = /\]\([^()]*\)/gu;
const MARK = /\p{M}/gu;

function decodedReferences(text: string): string {
  return text.replace(REFERENCE, (_, dec: string, hex: string, name: string) => {
    if (name !== undefined) return NAMED_REFERENCES[name.toLowerCase()] ?? "";
    const cp = dec !== undefined ? Number.parseInt(dec, 10) : Number.parseInt(hex, 16);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
  });
}
// The Latin letters a reader takes a text to spell.
function lettersOf(text: string): string {
  let letters = "";
  for (const ch of casefold(decodedReferences(text).normalize("NFKD"))) {
    const latin = CONFUSABLES[ch] ?? ch;
    if (latin >= "a" && latin <= "z") letters += latin;
  }
  return letters;
}
function spelled(letters: string): Severity | null {
  return letters === "blocking" || letters === "important" || letters === "minor" ? letters : null;
}
// The severity a text spells, as written or as a page shows it without its tags and link targets.
export function severitySpelled(text: string): Severity | null {
  return (
    spelled(lettersOf(text)) ?? spelled(lettersOf(text.replace(TAG, "").replace(LINK_TARGET, "]")))
  );
}
export function looksLikeSeverity(title: string): boolean {
  const folded = casefold(title.normalize("NFKD").replace(MARK, ""));
  const plain = folded.replace(EMPHASIS, "");
  return (
    LOOKS_LIKE.test(folded) || LOOKS_LIKE.test(plain) || LOOKS_LIKE_ASCII.test(asciiFolded(plain))
  );
}
// The text with l, 1, and | read as i, 0 as o, rn as m, and vv as w.
function asciiFolded(text: string): string {
  return text.replace(ASCII_LOOK_ALIKE, (s) =>
    s === "rn" ? "m" : s === "vv" ? "w" : s === "0" ? "o" : "i",
  );
}
// Whether every character is plain ASCII other than &, or a Latin letter carrying marks.
export function isPlainHeading(text: string): boolean {
  for (const ch of text) {
    const c = ch.codePointAt(0) as number;
    if (c >= 0x20 && c <= 0x7e) {
      if (c === 0x26) return false;
      continue;
    }
    const parts = ch.normalize("NFD");
    const base = parts[0] ?? "";
    const latin = (base >= "a" && base <= "z") || (base >= "A" && base <= "Z");
    if (!latin || parts.length === 1 || parts.slice(1).replace(MARK, "") !== "") return false;
  }
  return true;
}
// The severity a table row's cell reads as, when the line is a row.
export function severityCell(line: string): Severity | null {
  if (!line.includes("|")) return null;
  for (const cell of line.split("|")) {
    const severity = severitySpelled(cell);
    if (severity) return severity;
  }
  return null;
}
