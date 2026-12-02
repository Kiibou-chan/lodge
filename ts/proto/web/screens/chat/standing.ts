import {
  CircleCheck,
  CircleDashed,
  CircleSlash,
  type LucideIcon,
  MessageCircleWarning,
} from "lucide-preact";
import type { Shown } from "../../api/records.ts";
import type { Recorded } from "./view.ts";

interface Standing {
  readonly title: string;
  // The few words a line in the chat adds; nothing while the record stands.
  readonly note: string | undefined;
  readonly icon: LucideIcon;
  readonly tone: string | undefined;
}
const openThreads = (shown: Shown) =>
  shown.threads.filter((thread) => thread.state === "open").length;

// How far a record the chat wrote down stands: what rests on an answer of hers stands at once, what the session
// concluded stays unconfirmed until she confirms it, and an open thread outranks both.
// A record that a later one replaced no longer stands at all.
export function standingOf(item: Recorded, shown: Shown | undefined): Standing {
  if (item.asked)
    return {
      title: "Taken back. The session asks you instead.",
      note: "Taken back",
      icon: CircleSlash,
      tone: undefined,
    };
  if (item.replaced)
    return {
      title: "Replaced by a later record",
      note: "Replaced",
      icon: CircleSlash,
      tone: undefined,
    };
  if (item.running)
    return {
      title: "The session is still working and may change this record.",
      note: "Not final yet",
      icon: CircleDashed,
      tone: undefined,
    };
  if (shown && openThreads(shown) > 0)
    return {
      title: "Has an open thread",
      note: "Open thread",
      icon: MessageCircleWarning,
      tone: "held",
    };
  if (shown?.confirmable)
    return {
      title:
        item.basis === "said"
          ? "Written from your answer. The check found something, so it is not confirmed."
          : "Concluded by the session, not confirmed",
      // What the session concluded stands under "Assumed", which says as much.
      note: item.basis === "said" ? "Not confirmed" : undefined,
      icon: CircleDashed,
      tone: "question",
    };
  return {
    title: item.basis === "said" ? "From your answer" : "Written by the session, confirmed",
    note: undefined,
    icon: CircleCheck,
    tone: "confirm",
  };
}
