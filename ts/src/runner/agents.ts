import { claudeCode } from "./agent-claude.ts";
import { type LocalAgent, Refused } from "./local-agent.ts";

const codexOff: LocalAgent = () => {
  throw new Refused("agent-off");
};
export const LOCAL_AGENTS: Readonly<Record<"claude-code" | "codex", LocalAgent>> = {
  "claude-code": claudeCode,
  codex: codexOff,
};
