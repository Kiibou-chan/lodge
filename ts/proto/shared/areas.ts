// The areas a detail question of a plan falls under, and who decides the questions of each: the
// author, or the planning session. The server and the page both read them from here.

export type Owner = "author" | "session";
export interface Area {
  readonly id: string;
  readonly name: string;
  // One line on which questions it holds.
  readonly what: string;
}
export const OTHER_AREA = "other";
export const BUILT_IN_AREAS: readonly Area[] = [
  { id: "data", name: "Data structures", what: "How what the project keeps is laid out" },
  { id: "split", name: "How the code is split", what: "Modules, their size, and what each does" },
  { id: "interfaces", name: "Interfaces between parts", what: "What one part calls of another" },
  { id: "libraries", name: "Libraries", what: "What is used from outside, and what is written" },
  { id: "errors", name: "Error handling", what: "What happens when something goes wrong" },
  { id: "tests", name: "Tests", what: "What is tested, and how" },
  { id: OTHER_AREA, name: "Fits no area", what: "Questions no other area takes" },
];
// Who decides where no setting says: the author where the way the code is cut shows, and where
// a question fits no area.
export const DEFAULT_OWNERS: Readonly<Record<string, Owner>> = {
  split: "author",
  interfaces: "author",
  [OTHER_AREA]: "author",
};
// The owner of an area the author added herself, where she has not set it.
export const ADDED_OWNER: Owner = "author";

export const AREA_PREFIX = "area.";
export const areaKey = (area: string) => `${AREA_PREFIX}${area}`;

// An area with who decides its questions in a project, and where that was set.
export interface OwnedArea extends Area {
  readonly owner: Owner;
  // Whether the author added it.
  readonly added: boolean;
}
