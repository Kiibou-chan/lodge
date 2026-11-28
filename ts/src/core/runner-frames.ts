import type { AgentKind } from "./runner-modes.ts";

// Characters of the agent-written reason an `exited` frame carries.
export const REASON_LIMIT = 2048;
// The runner's own reasons a session ended, by code, each with the one sentence every reader prints.
export const RUNNER_ENDS = {
  "cut-off": "a line of the agent's output was over 8 MiB, so the runner ended it",
  silent: "the agent failed and wrote nothing to standard error",
  "no-thread": "Codex printed no thread ID",
  "bad-thread": "Codex printed a malformed thread ID",
  unreadable: "Codex's output could not be read",
  "turn-unstarted": "a later Codex turn could not be started",
} as const;
export type RunnerEnd = keyof typeof RUNNER_ENDS;
// Why a session ended: the agent's own words, or a runner code; never free text under the runner.
export type EndReason =
  | { readonly by: "agent"; readonly text: string }
  | { readonly by: "runner"; readonly code: RunnerEnd };
export function isRunnerEnd(value: unknown): value is RunnerEnd {
  return typeof value === "string" && Object.hasOwn(RUNNER_ENDS, value);
}
export const FRAME_LIMIT = 2 * 1024 * 1024;
export const BRIEF_LIMIT = 1024 * 1024;
// UTF-8 bytes of the whole `--cloud=` argument.
export const CLOUD_ARGUMENT_LIMIT = 120 * 1024;
export const CLOUD_ID = /^session_[A-Za-z0-9]{1,64}$/u;
export const REFUSALS = [
  "malformed",
  "unknown-project",
  "folder-mismatch",
  "agent-off",
  "mode-off",
  "depth",
  "busy",
  "limit",
  "untrusted-folder",
  "no-cloud-id",
  "brief-too-long",
] as const;
export type Refusal = (typeof REFUSALS)[number];
// The most sessions one runner reports or is told about.
export const LIVE_LIMIT = 256;
export interface Start {
  readonly type: "start";
  readonly session: string;
  readonly project: string;
  readonly task: string;
  readonly agent: AgentKind;
  readonly brief: string;
  readonly token: string | null;
  // The mode the runner reported for this kind; "" for cloud.
  readonly mode: string;
  // "person" or an r- ID.
  readonly starter: string;
  readonly root: string;
  readonly depth: number;
}
export type ToRunner =
  | { readonly type: "challenge"; readonly proof: string }
  | { readonly type: "welcome"; readonly machine: string; readonly live: readonly string[] }
  | Start
  | {
      readonly type: "say";
      readonly session: string;
      readonly upTo: number;
      readonly text: string;
      readonly cloud: string | null;
    }
  | { readonly type: "stop"; readonly session: string }
  | { readonly type: "ping" };
export type FromRunner =
  | {
      readonly type: "hello";
      readonly version: string;
      readonly live: readonly string[];
      readonly agents: Readonly<Partial<Record<AgentKind, string>>>;
      readonly key: string;
    }
  | {
      readonly type: "started";
      readonly session: string;
      readonly mode: string;
      readonly cloud: string | null;
    }
  | { readonly type: "refused"; readonly session: string; readonly reason: Refusal }
  | { readonly type: "reply"; readonly session: string; readonly text: string }
  | { readonly type: "relayed"; readonly session: string; readonly upTo: number }
  // The say at `upTo` was not delivered, and none past it will be until it is sent again.
  | { readonly type: "declined"; readonly session: string; readonly upTo: number }
  | {
      readonly type: "exited";
      readonly session: string;
      readonly code: number | null;
      // null for a clean end or a stop.
      readonly reason: EndReason | null;
    }
  | { readonly type: "pong" };
// Why a frame was refused, as a code; `why` is for people and never decides anything.
export type FrameProblem = "frame" | "type" | "unknown-field" | "missing" | "invalid" | "too-long";
export type Parsed<T> =
  | { readonly kind: "parsed"; readonly message: T }
  | {
      readonly kind: "refused";
      readonly why: string;
      readonly problem: FrameProblem;
      // A known type, a field of its shape, and a well-formed r- ID; never a supplied name.
      readonly type: string | null;
      readonly field: string | null;
      readonly session: string | null;
    };
/** @public */
export interface Link {
  // false: the link is closed or dropped the frame.
  send(text: string): boolean;
  close(code: number, reason: string): void;
}
/** @public */
export interface LinkEvents {
  message(text: string): void;
  closed(code: number, reason: string): void;
}
