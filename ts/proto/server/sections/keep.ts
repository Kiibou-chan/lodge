import { snapshot } from "../snapshot.ts";

// One section of an area of the specification: a heading and the entries read under it.
export interface Section {
  readonly name: string;
  readonly entries: readonly string[];
}
// An area's sections, and whether the person took them or they are still a proposal.
export interface Sectioned {
  readonly accepted: boolean;
  readonly sections: readonly Section[];
}
// By project, then by the area's name. The server has no sections on an area, so the prototype
// keeps them between runs.
export type KeptSections = Readonly<Record<string, Readonly<Record<string, Sectioned>>>>;

const stored = snapshot<KeptSections>("sections.json", {});

export const sectionKeep = {
  all: stored.read,
  save: stored.save,
};
