import { call } from "./client.ts";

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
// A project's sections by the name of the area (answered by the prototype's server).
type Sections = Readonly<Record<string, Sectioned>>;

export const readSections = (project: string) => call<Sections>("sections-read", { project });
export const proposeSections = (project: string, area: string) =>
  call<Sections>("sections-propose", { project, area });
export const setSections = (project: string, area: string, sections: readonly Section[]) =>
  call<Sections>("sections-set", { project, area, sections });
export const dropSections = (project: string, area: string) =>
  call<Sections>("sections-drop", { project, area });
