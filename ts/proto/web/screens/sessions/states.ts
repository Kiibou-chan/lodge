import {
  Bot,
  CircleStop,
  LoaderCircle,
  type LucideIcon,
  MessageCircleQuestion,
} from "lucide-preact";
import type { Session } from "../../api/sessions.ts";

interface State {
  readonly title: string;
  readonly icon: LucideIcon;
  readonly tone: string | undefined;
}
const STATES: Readonly<Record<Session["state"] | "ended", State>> = {
  asks: { title: "Waiting for your answer", icon: MessageCircleQuestion, tone: "question" },
  working: { title: "Working", icon: LoaderCircle, tone: "go" },
  idle: { title: "Ready", icon: Bot, tone: "start" },
  ended: { title: "Ended", icon: CircleStop, tone: undefined },
};
export const stateOf = (session: Pick<Session, "ended" | "state">): State =>
  STATES[session.ended ? "ended" : session.state];

const AGENTS: Readonly<Record<string, string>> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cloud: "Cloud session",
};
export const AGENT_CHOICES = Object.entries(AGENTS).map(([id, label]) => ({ id, label }));
export const agentName = (agent: string) => AGENTS[agent] ?? agent;
