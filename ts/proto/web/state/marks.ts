import { signal } from "@preact/signals";
import { call } from "../api/client.ts";

// What stands for a project beside its name (`project-marks`, answered by the prototype's server).
export interface Mark {
  // The name of an icon, or null for the project's initials.
  readonly icon: string | null;
  // The name of a colour, or null for the one derived from the project's name.
  readonly hue: string | null;
}
const UNSET: Mark = { icon: null, hue: null };

const marks = signal<Readonly<Record<string, Mark>>>({});
// The name a renamed project is shown under; its address keeps the name it was made with.
const labels = signal<Readonly<Record<string, string>>>({});

export const markOf = (project: string): Mark => marks.value[project] ?? UNSET;

export const labelOf = (project: string): string => labels.value[project] ?? project;

export async function loadMarks(): Promise<void> {
  const read = await call<{ marks: Record<string, Mark>; labels: Record<string, string> }>(
    "project-marks",
  );
  marks.value = read.marks;
  labels.value = read.labels;
}
export async function setMark(project: string, mark: Mark): Promise<void> {
  await call("project-mark-set", { project, mark });
  await loadMarks();
}
