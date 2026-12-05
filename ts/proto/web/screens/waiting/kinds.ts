import {
  CheckCheck,
  CircleArrowRight,
  CirclePlay,
  FileClock,
  Flag,
  Hammer,
  type LucideIcon,
  MessageCircleQuestion,
  Radio,
  Route,
} from "lucide-preact";
import type { PartWaitWhat } from "../../../shared/partWaits.ts";
import type { Held, WaitingItem, WaitingKind } from "../../api/types.ts";

interface KindView {
  readonly label: string;
  readonly icon: LucideIcon;
  // Names a `--tone-*` colour of the look.
  readonly tone: "question" | "confirm" | "held" | "go" | "flag" | "start";
}
export const KINDS: Readonly<Record<WaitingKind, KindView>> = {
  thread: { label: "Thread", icon: MessageCircleQuestion, tone: "question" },
  proposal: { label: "Planning", icon: Route, tone: "start" },
  "decision to confirm": { label: "To confirm", icon: CheckCheck, tone: "confirm" },
  "held draft": { label: "Draft held back", icon: FileClock, tone: "held" },
  go: { label: "Approval", icon: CircleArrowRight, tone: "go" },
  flag: { label: "Flagged", icon: Flag, tone: "flag" },
  start: { label: "Ready to start", icon: CirclePlay, tone: "start" },
  started: { label: "Session started", icon: Radio, tone: "start" },
  part: { label: "Planning and building", icon: Hammer, tone: "question" },
};
const PART_WORDS: Readonly<Record<PartWaitWhat, string>> = {
  point: "Open point",
  questions: "Detail questions",
  look: "Step to look at",
  findings: "Findings and choices",
  asks: "Builder's question",
  card: "Question from the build",
  permission: "Build approval",
};

function idOf(item: WaitingItem): string {
  switch (item.kind) {
    case "part":
      return item.id;
    case "thread":
      return item.thread;
    case "proposal":
      return `proposal-${item.proposal}`;
    case "decision to confirm":
      return item.decision;
    case "held draft":
      return `held-${item.held}`;
    case "go":
    case "flag":
      return `${item.kind}-${item.task?.id ?? ""}`;
    case "start":
    case "started":
      return `start-${item.item}`;
  }
}
// The item's place in the address, stable while it waits.
export const itemKey = (item: WaitingItem) => `${item.project}~${idOf(item)}`;

// The line that says what is asked: for a held item, what it holds.
export function headline(item: WaitingItem, held: Held | undefined): string {
  if (item.kind !== "held draft" || !held) return item.question;
  if (held.kind === "add") return held.drafts[0]?.title ?? held.drafts[0]?.name ?? item.question;
  return (held.kind === "act" ? held.words : held.text) ?? item.question;
}

// A word on why the held item waits: flagged ones are in effect already.
export function kindLabel(item: WaitingItem): string {
  if (item.kind === "held draft" && item.state === "flagged") return "Written for you";
  if (item.kind === "thread" && item.session !== null) return "Session question";
  if (item.kind === "part") return PART_WORDS[item.what];
  return KINDS[item.kind].label;
}
