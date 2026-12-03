import type { Chat } from "../../api/chat.ts";
import { type Shown, showRecord } from "../../api/records.ts";
import { useLoad } from "../../parts/useLoad.ts";
import type { ChatView } from "./view.ts";

async function readRecords(project: string, ids: readonly string[]) {
  const shown = await Promise.all(ids.map((id) => showRecord(project, id)));
  return new Map(shown.map((each) => [each.level1.id, each]));
}
const NONE: ReadonlyMap<string, Shown> = new Map();

// The records a chat's lines name, as they read now. A record's check confirms it a moment after
// its line shows, with no entry of its own in the chat, so the records are read again with every
// entry and once more when the turn has ended.
export function useChatRecords(project: string, chat: ChatView | null, read: Chat | null) {
  const ids = chat?.items.flatMap((item) => (item.kind === "record" ? [item.record] : [])) ?? [];
  const records = useLoad(
    () => readRecords(project, ids),
    [project, ids.join(), read?.events.length, read?.state],
    "The records did not load",
  );
  return { shown: records.data ?? NONE, reload: records.reload };
}
