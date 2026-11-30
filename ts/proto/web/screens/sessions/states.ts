import {
  Bot,
  CircleStop,
  LoaderCircle,
  type LucideIcon,
  MessageCircleQuestion,
} from "lucide-preact";
import type { SessionSummary } from "../../api/sessions.ts";

interface State {
  readonly id: string;
  readonly title: string;
  readonly icon: LucideIcon;
  readonly tone: string | undefined;
  // Folded until the person unfolds it.
  readonly folded?: boolean;
}
// The groups of the sessions list, the one that needs the person first.
const STATES: readonly State[] = [
  { id: "asks", title: "Ask you", icon: MessageCircleQuestion, tone: "question" },
  { id: "working", title: "At work", icon: LoaderCircle, tone: "go" },
  { id: "idle", title: "Wait for your next message", icon: Bot, tone: "start" },
  { id: "ended", title: "Ended", icon: CircleStop, tone: undefined, folded: true },
];

export const stateOf = (session: SessionSummary): State =>
  STATES.find((state) => state.id === (session.ended ? "ended" : session.state)) ??
  (STATES[0] as State);

export const nameOf = (session: SessionSummary) => session.task?.title ?? "Project chat";

const AGENTS: Readonly<Record<string, string>> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cloud: "Cloud session",
};
export const AGENT_CHOICES = Object.entries(AGENTS).map(([id, label]) => ({ id, label }));
export const agentName = (agent: string) => AGENTS[agent] ?? agent;

// The sessions by state, the newest first in each; a state with none is left out.
export function grouped(sessions: readonly SessionSummary[]) {
  const newest = [...sessions].sort((a, b) => b.started.localeCompare(a.started));
  return STATES.map((state) => ({
    state,
    sessions: newest.filter((session) => stateOf(session) === state),
  })).filter((group) => group.sessions.length > 0);
}
