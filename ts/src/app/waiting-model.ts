import type { AgentKind } from "#core";
import type { HeldState } from "./act-model.ts";
import type { StartWaitReason } from "./start-items.ts";

export const WaitingKind = {
  HELD: "held draft",
  CONFIRM: "decision to confirm",
  THREAD: "thread",
  START: "start",
  STARTED: "started",
} as const;
export interface WaitingAbout {
  readonly id: string;
  readonly title: string | null;
}
// The task a work item is or belongs to.
export interface WaitingTask {
  readonly id: string;
  readonly title: string;
  readonly step: string;
}
interface WaitingAnswer {
  readonly operation: string;
  readonly fields: Readonly<Record<string, string | number | readonly string[]>>;
  // The body fields the person supplies.
  readonly needs: readonly string[];
}
interface WaitingCommon {
  readonly project: string;
  readonly question: string;
  // Empty unless the asker gave options.
  readonly options: readonly string[];
  readonly about: WaitingAbout | null;
  // Null unless the item is about a task or an artefact.
  readonly task: WaitingTask | null;
  readonly by: string;
  readonly at: string;
  readonly answers: readonly WaitingAnswer[];
}
export type WaitingItem =
  | (WaitingCommon & {
      readonly kind: typeof WaitingKind.HELD;
      readonly held: number;
      readonly state: HeldState;
    })
  | (WaitingCommon & { readonly kind: typeof WaitingKind.CONFIRM; readonly decision: string })
  | (WaitingCommon & {
      readonly kind: typeof WaitingKind.THREAD;
      readonly thread: string;
      // The session that asked, or null.
      readonly session: string | null;
    })
  | (WaitingStart & { readonly kind: typeof WaitingKind.START; readonly reason: StartWaitReason })
  | (WaitingStart & { readonly kind: typeof WaitingKind.STARTED; readonly session: string });
// A start item: its ID, and the agent kind, starter, and root task of the start.
interface WaitingStart extends WaitingCommon {
  readonly item: string;
  readonly agent: AgentKind;
  readonly starter: string;
  readonly root: string;
}
export interface WaitingSource {
  waitingFor(project: string, person: string): Promise<readonly WaitingItem[]>;
}
