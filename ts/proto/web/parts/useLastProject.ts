import { useEffect } from "preact/hooks";
import { recall, remember } from "../state/remembered.ts";

// The project a place shows while all projects are open: the one in the address, or else the one
// it showed last.
export function useLastProject(place: string, project: string | undefined): string | undefined {
  const name = `project/${place}`;
  useEffect(() => {
    if (project) remember(name, project);
  }, [name, project]);
  return project ?? recall<string | undefined>(name, undefined);
}
