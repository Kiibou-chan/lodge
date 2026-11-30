import { CircleCheck, CircleDashed, type LucideIcon, MessageCircleWarning } from "lucide-preact";
import type { Recorded } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";

interface Standing {
  readonly title: string;
  // The few words a line in the chat adds; nothing while the record stands.
  readonly note: string | undefined;
  readonly icon: LucideIcon;
  readonly tone: string | undefined;
}
const openThreads = (shown: Shown) =>
  shown.threads.filter((thread) => thread.state === "open").length;

// How far a record the chat wrote down stands: her own words stand at once, what the session
// concluded stays unconfirmed until she confirms it, and an open thread outranks both.
export function standingOf(item: Recorded, shown: Shown | undefined): Standing {
  if (shown && openThreads(shown) > 0)
    return {
      title: "Has an open thread",
      note: "Open thread",
      icon: MessageCircleWarning,
      tone: "held",
    };
  if (shown?.confirmable)
    return {
      title: "Written by the session, not confirmed",
      note: "Not confirmed",
      icon: CircleDashed,
      tone: "question",
    };
  return {
    title: item.basis === "said" ? "In your words" : "Written by the session, confirmed",
    note: undefined,
    icon: CircleCheck,
    tone: "confirm",
  };
}
