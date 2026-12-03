import type { GitLanes } from "../../shared/gitLanes.ts";
import type { RecordMap } from "../../shared/recordMap.ts";
import type { SettingFrom } from "../../shared/sessions.ts";
import { call } from "./client.ts";
import type { SettingPlace } from "./settings.ts";

// One level a setting is looked up at, with what it sets there and whether its value holds.
export interface StackLevel {
  readonly from: SettingFrom;
  readonly value: string | null;
  readonly holds: boolean;
}
export interface SettingStack {
  readonly key: string;
  readonly levels: readonly StackLevel[];
}

export const readRecordMap = (project: string) => call<RecordMap>("record-map", { project });
export const readLanes = (project: string) => call<GitLanes>("git-lanes", { project });
export const readStacks = ({ project, plan, row }: SettingPlace) =>
  call<readonly SettingStack[]>("setting-stack", {
    ...(project === null ? {} : { project }),
    ...(plan === undefined ? {} : { plan }),
    ...(row === undefined ? {} : { row }),
  });
