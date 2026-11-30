import {
  type Accounts,
  type ActHandlers,
  type Actor,
  type Artefacts,
  type Clock,
  type Dispatch,
  type Exporters,
  type ExportTargets,
  type GitFacts,
  type IdSource,
  Lodge,
  type Placements,
  type Projects,
  type Runs,
  type StartItems,
  type StartsSettings,
  type Tasks,
  type WorkflowStores,
  type ZeroTwoCopy,
} from "#app";
import type { CoreSettings, Timers } from "#core";
import type { Hub } from "./runner-hub.ts";
export interface Moving {
  readonly read: (repository: string, rev: string, settingsRev: string) => Promise<ZeroTwoCopy>;
  readonly targets: ExportTargets;
  readonly exporters: Exporters;
}

// The runner hub and the dispatch over it; absent, no session is launched or relayed.
export interface Runners {
  readonly dispatch: Dispatch;
  readonly hub: Hub;
  readonly placements: Placements;
  readonly starts: StartsSettings;
  readonly timers: Timers;
  enterStep(project: string, task: string): Promise<void>;
  // What the person reads before she launches on task: the brief the session would get, and
  // the last event of the task it shows, read first.
  read(project: string, task: string): Promise<{ readonly seen: number; readonly brief: string }>;
}
export interface ApiOptions {
  readonly moving?: Moving;
  readonly accounts: Accounts;
  readonly projects: Projects;
  readonly tasks: Tasks;
  readonly runs: Runs;
  readonly startItems: StartItems;
  readonly artefacts: Artefacts;
  readonly lodgeFor: (project: string, settings: CoreSettings, actor: Actor) => Lodge;
  readonly clock: Clock;
  readonly random: (bytes: number) => Uint8Array;
  readonly version: string;
  readonly log: (text: string) => void;
  readonly runners?: Runners;
  // Workflow stores and the git facts behind claims; absent, the project runs without workflows.
  readonly workflow?: WorkflowStores;
  // Act handlers beside the registered ones, over the same workflow stores.
  readonly acts?: ActHandlers;
  readonly facts?: GitFacts;
}
export function lodgesOver(
  projects: Projects,
  clock: Clock,
  ids: IdSource,
): ApiOptions["lodgeFor"] {
  return (project, settings, actor) =>
    new Lodge(projects.storeFor(project, actor), clock, ids, settings, actor);
}

export const MAX_REQUEST_BODY_SIZE = 8 * 1024 * 1024;
