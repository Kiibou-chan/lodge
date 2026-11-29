import { branchNameProblem, type ProcessSettings } from "#core";
import type { ActEffect } from "./act-model.ts";
import { Conflict, LodgeError } from "./errors.ts";
import { exportTargetProblem } from "./export-rules.ts";
import type { Actor } from "./ports.ts";
import type { ActHandler, Settings } from "./workflow-ports.ts";

const KEYS = ["repository", "remote", "base", "silentAfter"] as const;
type Key = (typeof KEYS)[number];
type Patch = Partial<ProcessSettings>;
function patch(payload: unknown, repository: boolean | null): Patch {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload))
    throw new LodgeError("settings: an object");
  const entries = Object.entries(payload);
  if (!entries.length) throw new LodgeError("settings: name a setting to change");
  for (const [key, value] of entries) {
    if (!KEYS.includes(key as Key)) throw new LodgeError(`unknown setting ${key}`);
    if (repository === false && key !== "silentAfter")
      throw new LodgeError(`settings-change cannot name ${key}; use repository-change`);
    if (repository === true && key === "silentAfter")
      throw new LodgeError("repository-change cannot name silentAfter; use settings-change");
    if (key === "silentAfter") {
      if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 1440)
        throw new LodgeError("silentAfter is a whole number of minutes from 1 to 1440");
    } else if (
      !(key === "repository" && value === null) &&
      (typeof value !== "string" || value === "" || /\p{Cc}/u.test(value))
    )
      throw new LodgeError(`${key}: nonempty text without control characters`);
  }
  const p = payload as Patch;
  if (repository && !entries.some(([key]) => key !== "silentAfter"))
    throw new LodgeError("repository-change names repository, remote, or base");
  return p;
}
// The one validation of process settings, shared with the settings adapter.
export function processSettingsProblem(settings: ProcessSettings): string | null {
  const { repository, remote, base, silentAfter } = settings;
  if (!Number.isInteger(silentAfter) || silentAfter < 1 || silentAfter > 1440)
    return "silentAfter is a whole number of minutes from 1 to 1440";
  const target =
    repository === null ? null : exportTargetProblem({ repository, branch: "main", remote });
  if (target) return target;
  for (const [field, value] of [
    ["remote", remote],
    ["base", base],
  ]) {
    if (value === "" || /\p{Cc}/u.test(value ?? "") || value?.startsWith("-"))
      return `the ${field} is one line, not empty, and does not start with -`;
  }
  const branch = branchNameProblem(base);
  return branch === null ? null : `base: ${branch}`;
}
export async function setWorkflowSettings(
  settings: Settings,
  project: string,
  actor: Actor,
  payload: unknown,
): Promise<unknown> {
  if (actor.kind !== "person")
    throw new LodgeError("only a person sets settings directly; use relay");
  const p = patch(payload, null);
  const read = await settings.of(project);
  const problem = processSettingsProblem({ ...read, ...p });
  if (problem) throw new LodgeError(problem);
  return settings.set(project, actor, { ...read, ...p }, null, null, read);
}
type Snapshot = { readonly values: Patch; readonly settingsVersion?: number };
function snapshots(effect: ActEffect): { before: Snapshot; after: Snapshot } {
  return effect as { before: Snapshot; after: Snapshot };
}
export function settingsChange(settings: Settings, repository = false): ActHandler {
  async function reversible(project: string, effect: ActEffect) {
    const { after } = snapshots(effect),
      current = await settings.of(project);
    const changed = Object.entries(after.values).find(
      ([key, value]) => current[key as Key] !== value,
    );
    return changed ? `${changed[0]} changed since this act; nothing can be reversed` : null;
  }
  return {
    scope: "project",
    async check(project, _actor, payload) {
      try {
        const p = patch(payload, repository);
        const problem = processSettingsProblem({ ...(await settings.of(project)), ...p });
        return problem ? [problem] : [];
      } catch (error) {
        if (error instanceof LodgeError) return [error.message];
        throw error;
      }
    },
    async apply(project, actor, payload, stamp) {
      const p = patch(payload, repository),
        read = await settings.of(project);
      const before = Object.fromEntries(Object.keys(p).map((key) => [key, read[key as Key]]));
      const effect = { before: { values: before }, after: { values: p } };
      const written = await settings.set(
        project,
        actor,
        { ...read, ...p },
        null,
        { ...stamp, effect },
        read,
      );
      return written === "already"
        ? "already"
        : { ...effect, after: { ...effect.after, settingsVersion: written.seq } };
    },
    reversible,
    async reverse(project, actor, effect, _reason, stamp) {
      const { before, after } = snapshots(effect),
        read = await settings.of(project);
      const changed = Object.entries(after.values).find(
        ([key, value]) => read[key as Key] !== value,
      );
      if (changed)
        throw new Conflict(`${changed[0]} changed since this act; nothing can be reversed`);
      if (repository && after.settingsVersion === undefined)
        throw new Conflict("the repository change has no settings version");
      const written = await settings.set(
        project,
        actor,
        { ...read, ...before.values },
        repository ? (after.settingsVersion ?? null) : null,
        stamp,
        read,
      );
      return written === "already" ? "already" : "done";
    },
  };
}
