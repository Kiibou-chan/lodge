import type { AgentKind } from "#core";

// Where and how lodge launched a session, and the chain of starts above it.
export interface Placement {
  readonly session: string;
  readonly task: string;
  readonly machine: string;
  readonly kind: AgentKind;
  // As the runner reported it in `started`; "" for cloud.
  readonly mode: string;
  // Claude Code's session ID, cloud only.
  readonly cloud: string | null;
  // The session's conversation thread.
  readonly thread: string;
  // Cursor (event seq) of the last relayed message, 0 for none.
  readonly relayed: number;
  // "person" or an r- ID.
  readonly starter: string;
  readonly parent: string | null;
  // The task of the person's start at the top of the chain.
  readonly root: string;
  readonly depth: number;
}
// A placement is live while its session's run has not ended.
export interface Placements {
  // Event run-placed.
  place(project: string, placement: Placement): Promise<void>;
  // Event run-placement-started.
  started(project: string, session: string, mode: string, cloud: string | null): Promise<void>;
  // Event run-relayed; the position never moves back.
  relayedUpTo(project: string, session: string, upTo: number): Promise<void>;
  ofSession(
    project: string,
    session: string,
  ): Promise<(Placement & { readonly live: boolean }) | null>;
  // Live only.
  ofThread(project: string, thread: string): Promise<Placement | null>;
  liveOn(
    machine: string,
  ): Promise<readonly { readonly project: string; readonly placement: Placement }[]>;
  // Live only.
  ofCloud(project: string, cloud: string): Promise<Placement | null>;
  // Every live cloud placement.
  liveCloud(): Promise<readonly { readonly project: string; readonly placement: Placement }[]>;
  // Every live descendant.
  below(project: string, session: string): Promise<readonly Placement[]>;
  counts(project: string, root: string): Promise<{ readonly live: number; readonly total: number }>;
}
