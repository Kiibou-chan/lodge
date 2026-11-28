import { claudeCode } from "./agent-claude.ts";
import { codexAgent } from "./agent-codex.ts";
import type { LocalAgent } from "./local-agent.ts";

export const LOCAL_AGENTS: Readonly<Record<"claude-code" | "codex", LocalAgent>> = {
  "claude-code": claudeCode,
  codex: codexAgent,
};
