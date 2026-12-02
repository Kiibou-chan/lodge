import { useRouter } from "wouter-preact";

// The word for all projects, where a scope is kept by name.
export const ALL = "all";
const PROJECTS = "/projects/";

// What every address of a scope starts with: nothing for all projects, and `/projects/<name>`
// for one project.
export const baseOf = (scope: string | null) =>
  scope === null ? "" : `${PROJECTS}${encodeURIComponent(scope)}`;

// The project an address is narrowed to, or null where it shows all projects.
export function scopeIn(address: string): string | null {
  if (!address.startsWith(PROJECTS)) return null;
  const name = address.slice(PROJECTS.length).split("/")[0] ?? "";
  return name === "" ? null : decodeURIComponent(name);
}

// The project every place is narrowed to, or null while all projects show.
export function useScope(): string | null {
  return scopeIn(useRouter().base);
}

// The address of a place of one project, as a link from the page that is open: inside the
// project it does not repeat the name, across all projects the name follows the place, and
// from another project it is the whole address (`~` leaves the open scope).
export function projectPath(place: string, project: string, rest = ""): string {
  const scope = scopeIn(location.pathname);
  if (scope === null) return `/${place}/${encodeURIComponent(project)}${rest}`;
  return scope === project ? `/${place}${rest}` : `~${baseOf(project)}/${place}${rest}`;
}
