import { ListTree, NotebookPen } from "lucide-preact";
import { useState } from "preact/hooks";
import { Link } from "wouter-preact";
import { readChat, sayInChat } from "../../api/chat.ts";
import { type Shown, showRecord } from "../../api/records.ts";
import { boardPath } from "../../parts/taskPaths.ts";
import { useLoad, usePolled } from "../../parts/useLoad.ts";
import { labelOf, loadMarks } from "../../state/marks.ts";
import { Composer } from "../sessions/Composer.tsx";
import { agentName, stateOf } from "../sessions/states.ts";
import { ChatFlow } from "./ChatFlow.tsx";
import { ChatOutline } from "./ChatOutline.tsx";
import { Recorded } from "./Recorded.tsx";

const POLL_MS = 2000;
type Sheet = "outline" | "recorded";

async function readRecords(project: string, ids: readonly string[]) {
  const shown = await Promise.all(ids.map((id) => showRecord(project, id)));
  return new Map(shown.map((each) => [each.level1.id, each]));
}
const NONE: ReadonlyMap<string, Shown> = new Map();

// A project's chat, where its work begins: the talk in the middle, its outline on the left, and
// what it recorded on the right. On a narrow screen the two sides open as sheets.
export function ChatScreen({ project }: { readonly project: string }) {
  const loaded = usePolled(() => readChat(project), [project], POLL_MS);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const chat = loaded.data?.project === project ? loaded.data : null;
  const ids = chat?.items.flatMap((item) => (item.kind === "record" ? [item.record] : [])) ?? [];
  const records = useLoad(() => readRecords(project, ids), [project, ids.join()]);
  if (loaded.error) return <p class="empty error">{loaded.error}</p>;
  if (!chat) return null;
  const state = stateOf({ ended: null, state: chat.state });
  const changed = () => {
    loaded.reload();
    records.reload();
    // A rename the chat carried out changes the project's label.
    void loadMarks();
  };
  const goTo = (item: string) => {
    setSheet(null);
    document.getElementById(item)?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const toggle = (which: Sheet) => setSheet(sheet === which ? null : which);
  const cards = ids.length;
  return (
    <section class="screen chat-screen" data-sheet={sheet ?? undefined}>
      <header class="chat-head">
        <nav class="crumbs" aria-label="Where this chat is">
          <Link href={boardPath(project)}>Overview</Link>
        </nav>
        <h1>{labelOf(project)}</h1>
        <span class="meta">Project chat · {agentName(chat.agent)}</span>
        <span class="chat-sheets">
          <button
            type="button"
            aria-pressed={sheet === "outline"}
            onClick={() => toggle("outline")}
          >
            <ListTree size={15} aria-hidden="true" />
            Outline
          </button>
          <button
            type="button"
            aria-pressed={sheet === "recorded"}
            onClick={() => toggle("recorded")}
          >
            <NotebookPen size={15} aria-hidden="true" />
            Recorded {cards > 0 && <strong>{cards}</strong>}
          </button>
        </span>
      </header>
      <aside class="chat-side chat-outline" aria-label="Outline of the talk">
        <ChatOutline chat={chat} onGo={goTo} />
      </aside>
      <div class="chat-middle">
        <ChatFlow chat={chat} records={records.data ?? NONE} onChanged={changed} />
        <div class="chat-foot">
          <p class="status-line" data-tone={state.tone} role="status">
            <state.icon size={13} aria-hidden="true" />
            {chat.status}
          </p>
          <Composer
            state={chat.state === "working" ? "working" : "idle"}
            onSend={async (text) => {
              await sayInChat(project, text);
              loaded.reload();
            }}
          />
        </div>
      </div>
      <aside class="chat-side chat-recorded" aria-label="What the talk recorded">
        <Recorded chat={chat} records={records.data ?? NONE} onGo={goTo} />
      </aside>
      {sheet && (
        <button
          type="button"
          class="sheet-shade"
          aria-label="Close the sheet"
          onClick={() => setSheet(null)}
        />
      )}
    </section>
  );
}
