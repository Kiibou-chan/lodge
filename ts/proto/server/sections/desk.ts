import type { Ask } from "../chats/asking.ts";
import type { KeptSections, Section, Sectioned } from "./keep.ts";
import { proposeSections, type Sorted } from "./propose.ts";

interface Area {
  readonly name: string;
  readonly title: string;
  readonly intro: string;
  readonly placed: readonly { readonly entry: Sorted; readonly depth: number }[];
}
interface Deps {
  readonly kept: KeptSections;
  readonly save: (sections: KeptSections) => Promise<void>;
  // Puts a question to a model, where the prototype was started with one.
  readonly ask: Ask | undefined;
  // A project's specification, by area.
  readonly areas: (project: string) => Promise<readonly Area[]>;
}
const isSections = (given: unknown): given is readonly Section[] =>
  Array.isArray(given) &&
  given.every(
    (each: Partial<Section>) =>
      typeof each.name === "string" &&
      each.name.trim() !== "" &&
      Array.isArray(each.entries) &&
      each.entries.every((entry) => typeof entry === "string"),
  );

// The sections of a project's areas: reads them, has a model propose them for one area, and takes
// the person's acceptance, her changes, or her refusal.
export function sectionDesk({ kept, save, ask, areas }: Deps) {
  let all = kept;
  async function put(project: string, area: string, sectioned: Sectioned | null) {
    const { [area]: _, ...rest } = all[project] ?? {};
    all = { ...all, [project]: sectioned ? { ...rest, [area]: sectioned } : rest };
    await save(all);
    return all[project];
  }
  async function propose(project: string, name: string) {
    if (!ask)
      throw new Error("The prototype runs without a model. Start it with one to propose sections.");
    const area = (await areas(project)).find((each) => each.name === name);
    if (!area) throw new Error(`The project has no area named ${name}.`);
    const entries = area.placed.map(({ entry, depth }) => ({ ...entry, depth }));
    const sections = await proposeSections(ask, area.title, area.intro, entries);
    return put(project, name, { accepted: false, sections });
  }
  return {
    // The desk's answer to one of its operations, or undefined for any other.
    async answer(operation: string, body: Record<string, unknown>): Promise<unknown> {
      if (!operation.startsWith("sections-")) return undefined;
      const project = body["project"] as string;
      const area = body["area"] as string;
      if (operation === "sections-read") return all[project] ?? {};
      if (operation === "sections-propose") return propose(project, area);
      if (operation === "sections-drop") return put(project, area, null);
      if (operation !== "sections-set") return undefined;
      if (!isSections(body["sections"]))
        throw new Error("sections-set needs each section's name and its entries");
      return put(project, area, { accepted: true, sections: body["sections"] });
    },
  };
}
