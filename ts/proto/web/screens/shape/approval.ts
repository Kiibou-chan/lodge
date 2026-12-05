import type { ChatView, Proposed } from "../chat/view.ts";
import { carriedBy } from "../planpage/carried.ts";

// The proposal of a plan's shape of the code that waits for the author's approval, which is the one
// the plan's page carries in its box; null where the plan waits for something else or for nothing.
export function shapeProposal(chat: ChatView, of: string): Proposed | null {
  const carried = carriedBy(chat, of);
  return carried?.task.level === "shape" ? carried.proposal : null;
}
