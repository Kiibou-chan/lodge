import type { Actor } from "#app";
import { ApiError } from "./errors.ts";
import type { ApiOptions } from "./options.ts";

// The settings of project, null when it does not exist; refused for a person who is not one of
// the members of a project that exists.
export async function settingsFor(
  options: ApiOptions,
  project: string,
  actor: Actor,
): Promise<Readonly<Record<string, unknown>> | null> {
  const settings = await options.projects.settings(project);
  if (settings === null || actor.kind !== "person") return settings;
  if (!(await options.projects.members(project)).has(actor.name))
    throw new ApiError("forbidden", `${actor.name} is not a member of project ${project}`);
  return settings;
}
