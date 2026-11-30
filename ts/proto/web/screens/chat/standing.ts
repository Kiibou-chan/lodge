import { CircleCheck, CircleDashed, type LucideIcon, MessageCircleWarning } from "lucide-preact";
import type { Recorded } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";

interface Standing {
  readonly title: string;
  readonly icon: LucideIcon;
  readonly tone: string | undefined;
}
const openThreads = (shown: Shown) =>
  shown.threads.filter((thread) => thread.state === "open").length;

// How far a record the chat wrote down stands: her own words stand at once, what the session
// concluded stays unconfirmed until she confirms it, and an open thread outranks both.
export function standingOf(item: Recorded, shown: Shown | undefined): Standing {
  if (shown && openThreads(shown) > 0)
    return { title: "Thread open", icon: MessageCircleWarning, tone: "held" };
  if (shown?.confirmable)
    return { title: "Its reading, not confirmed", icon: CircleDashed, tone: "question" };
  return {
    title: item.basis === "said" ? "In your words" : "Its reading, confirmed",
    icon: CircleCheck,
    tone: "confirm",
  };
}
