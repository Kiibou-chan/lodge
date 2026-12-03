// The one chain a setting is looked up along: the row, the planner's suggestion for it, each
// plan from the nearest up to the part's, the project, and all projects. The first that holds a
// value gives it.
import type { Listed, Suggests } from "../../shared/planCalls.ts";
import { planningOf, planOn, stepsOf } from "../../shared/plans.ts";
import type { Setting, SettingFrom } from "../../shared/sessions.ts";
import type { KeptSettings } from "./keep.ts";

// Where a setting is set: for all projects (`project` null), for a project, for the plan of a
// part or subpart, or for one row of a plan.
export interface Place {
  readonly project: string | null;
  readonly plan?: string | undefined;
  readonly row?: string | undefined;
}
const ALL_SCOPE = "all";
export function scopeKey({ project, plan, row }: Place): string {
  if (project === null) return ALL_SCOPE;
  if (row !== undefined) return `project/${project}/row/${row}`;
  if (plan !== undefined) return `project/${project}/plan/${plan}`;
  return `project/${project}`;
}

interface Link {
  readonly from: SettingFrom;
  // The scope whose values it reads, or the suggestion it gives.
  readonly scope?: string;
  readonly suggests?: Suggests;
}

const fromSuggestion = (suggests: Suggests, key: string) =>
  key.endsWith(".model") ? suggests.model : key.endsWith(".effort") ? suggests.effort : undefined;

// The chain for a place, nearest first. A row's suggestion is on it where `suggestions` says
// suggestions are used, once the row has its go.
export function chainOf(
  place: Place,
  events: readonly Listed[],
  suggestions: boolean,
): readonly Link[] {
  const all: Link = { scope: ALL_SCOPE, from: { kind: "all" } };
  const { project } = place;
  if (project === null) return [all];
  const { plans } = planningOf(events);
  const row = place.row === undefined ? undefined : stepsOf(plans).get(place.row);
  const links: Link[] = [];
  if (place.row !== undefined) links.push({ scope: scopeKey(place), from: { kind: "row" } });
  if (row?.suggests && suggestions && row.state !== "draft")
    links.push({ suggests: row.suggests, from: { kind: "suggestion", why: row.suggests.why } });
  const seen = new Set<string>();
  for (let of = row?.under ?? place.plan; of !== undefined && !seen.has(of); ) {
    seen.add(of);
    const plan = planOn(plans, of);
    links.push({
      scope: scopeKey({ project, plan: of }),
      from: { kind: "plan", of, name: plan?.name ?? of },
    });
    of = plan?.parent ?? undefined;
  }
  links.push({ scope: scopeKey({ project }), from: { kind: "project" } }, all);
  return links;
}

// The first value of a key along a chain, with where it came from; `fallback` where none holds.
export function settingAlong(
  kept: KeptSettings,
  key: string,
  links: readonly Link[],
  fallback: string | null,
): Setting {
  for (const link of links) {
    const value =
      link.suggests !== undefined
        ? fromSuggestion(link.suggests, key)
        : kept.values[link.scope ?? ""]?.[key];
    if (value !== undefined) return { value, from: link.from };
  }
  return { value: fallback, from: { kind: "default" } };
}
