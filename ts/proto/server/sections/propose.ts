import { type Ask, JSON_ONLY } from "../chats/asking.ts";
import type { Section } from "./keep.ts";

// An entry as the proposal reads it.
export interface Sorted {
  readonly id: string;
  readonly title: string;
  readonly statement: string;
  // How far it is indented under the entry it rests on.
  readonly depth: number;
}
const STATEMENT = 220;
const label = (at: number) => `E${at + 1}`;

const question = (area: string, intro: string, entries: readonly Sorted[]) =>
  `An area of a project's specification has grown long. The area is called "${area}": ${intro}

Its entries, in their order. An indented entry rests on the one above it and stays with it.
${entries
  .map(
    ({ title, statement, depth }, at) =>
      `${"  ".repeat(depth)}${label(at)}: ${title}. ${statement.slice(0, STATEMENT)}`,
  )
  .join("\n")}

Sort the entries into sections so that a person can read the area from top to bottom.
Make between three and eight sections, each about one subject, in the order a reader needs them.
Every entry goes into exactly one section, and no section has fewer than two entries.
A section's name is two to five plain words in British English, with only the first word capitalised and a comma before the "and" of a list, and says what its entries are about.

${JSON_ONLY}: {"sections": [{"name": "<name>", "entries": ["<E number>"]}]}.`;

function read(answer: string): readonly { name: unknown; entries: unknown }[] {
  try {
    const { sections } = JSON.parse(answer.replace(/^```(?:json)?|```$/gu, "").trim()) as {
      sections: unknown;
    };
    return Array.isArray(sections) ? sections : [];
  } catch {
    return [];
  }
}

// Sections for an area's entries, as a model sorts them. Each entry is in one section at most;
// one the answer leaves out is in none.
export async function proposeSections(
  ask: Ask,
  area: string,
  intro: string,
  entries: readonly Sorted[],
): Promise<readonly Section[]> {
  const ids = new Map(entries.map((entry, at) => [label(at), entry.id]));
  const taken = new Set<string>();
  const sections = read(await ask(question(area, intro, entries))).map(({ name, entries: of }) => ({
    name: typeof name === "string" ? name.trim() : "",
    entries: (Array.isArray(of) ? of : []).flatMap((each) => {
      const id = ids.get(String(each));
      if (id === undefined || taken.has(id)) return [];
      taken.add(id);
      return [id];
    }),
  }));
  const kept = sections.filter((section) => section.name !== "" && section.entries.length > 0);
  if (kept.length < 2) throw new Error("The model's answer held no sections. Try again.");
  return kept;
}
