import { rewindChat } from "../../api/chat.ts";
import { rewindPlanning } from "../../api/takeback.ts";
import { useRemembered } from "../../parts/Memory.tsx";
import { draftOf, POINT_DRAFTS, type PointDrafts } from "./pointDrafts.ts";
import type { ChatView } from "./view.ts";

// Goes back to just before one of her entries in a project's chat or a plan's chat, and hands
// her what she had written there, in the chat box and in the answers to its points.
export function useRewind(project: string, of: string | null, onDone: () => void) {
  const [, setDraft] = useRemembered("draft/chat", "");
  const [, setPointDrafts] = useRemembered<PointDrafts>(POINT_DRAFTS, {});
  return async (chat: ChatView, item: string) => {
    const written = await (of === null
      ? rewindChat(project, item)
      : rewindPlanning(project, of, item));
    setDraft(written.text);
    const points = new Map(chat.points.map((point) => [point.id, point]));
    setPointDrafts(
      Object.fromEntries(
        written.answers.map((each) => [each.point, draftOf(points.get(each.point), each.text)]),
      ),
    );
    onDone();
  };
}
