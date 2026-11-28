export type AgentKind = "claude-code" | "codex" | "cloud";
// Each kind's modes, narrow to wide.
export const MODES: Readonly<Record<AgentKind, readonly string[]>> = {
  "claude-code": ["default", "acceptEdits"],
  codex: ["read-only", "workspace-write"],
  cloud: [],
};
export function modeRank(kind: AgentKind, mode: string): number | null {
  const rank = MODES[kind].indexOf(mode);
  return rank < 0 ? null : rank;
}
export const MAX_DEPTH = 2;
// Characters of the agent-written reason an `exited` frame carries.
export const REASON_LIMIT = 2048;
