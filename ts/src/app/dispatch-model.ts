import type { AgentKind, Raises } from "#core";
import type { EndRun, RunOf, StartRun } from "./dispatch-runs.ts";
import type { Placements } from "./placements.ts";
import type { Actor } from "./ports.ts";
import type { Written } from "./results.ts";
import type { SessionReply } from "./run-model.ts";
import type { HubEvents, RunnerHub } from "./runner-hub.ts";
import type { Runs } from "./runs.ts";
import type { StartItems, StartWaitReason } from "./start-items.ts";
import type { MayStart, StartsSettings } from "./start-rules.ts";
import type { StepRunDeps } from "./step-runs.ts";
import type { ProjectTasks } from "./tasks.ts";

export interface LaunchRequest {
  readonly project: string;
  readonly task: string;
  readonly agent: AgentKind;
  // An a- artefact for the thread, or null for the task.
  readonly subject: string | null;
  // The last event of the task the person read; null from a session.
  readonly seen: number | null;
  // The workflow step a step run is launched for; null or absent for a plain launch.
  readonly step?: string | null;
}
export type LaunchAnswer =
  | {
      readonly kind: "started";
      readonly session: string;
      readonly machine: string;
      readonly cloud: string | null;
    }
  | { readonly kind: "waiting"; readonly item: string; readonly reason: StartWaitReason }
  | { readonly kind: "refused"; readonly why: string };
export interface Dispatch extends HubEvents {
  launch(actor: Actor, request: LaunchRequest): Promise<LaunchAnswer>;
  // Person only; launches a waiting start that is for her.
  acceptStart(actor: Actor, project: string, item: string, seen: number): Promise<LaunchAnswer>;
  // The sessions stopped, the named one first; none when the named one has already ended.
  stop(actor: Actor, project: string, session: string): Promise<readonly string[]>;
  // The session's run has ended outside dispatch (its SessionEnd hook); ends and stops its tree,
  // the session itself included.
  sessionEnded(project: string, session: string): Promise<void>;
  // A cloud session's reply from its hook, written as the session in its thread; null when no live
  // cloud placement of project has its claudeSession as its cloud ID.
  cloudReply(
    project: string,
    reply: SessionReply,
  ): Promise<{ readonly session: string; readonly machine: string } | null>;
}
// Write one message as actor on ref, by the writer named, as the one message write path does.
type WriteAs = (
  project: string,
  actor: Actor,
  ref: string,
  raises: Raises | null,
  by: string,
  text: string,
) => Promise<Written>;
export interface DispatchDeps {
  readonly hub: RunnerHub;
  readonly starts: StartsSettings;
  readonly placements: Placements;
  readonly items: StartItems;
  readonly rules: (project: string) => MayStart;
  readonly steps: StepRunDeps;
  readonly runs: {
    readonly all: Runs["runs"];
    readonly startRun: StartRun;
    readonly endRun: EndRun;
    readonly runOf: RunOf;
  };
  readonly brief: (project: string, task: string) => Promise<string>;
  readonly tasks: (project: string) => Pick<ProjectTasks, "show">;
  readonly lastEvent: (project: string, task: string) => Promise<number>;
  readonly write: WriteAs;
  // Close the thread as lodge with its note.
  readonly close: (project: string, thread: string, text: string) => Promise<void>;
}
