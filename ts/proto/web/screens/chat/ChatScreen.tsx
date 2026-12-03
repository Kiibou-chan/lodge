import { Braces, ListTree, NotebookPen } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { Link } from "wouter-preact";
import { readChat, rewindChat, sayInChat, stopTurn } from "../../api/chat.ts";
import { readOptions } from "../../api/options.ts";
import { type Shown, showRecord } from "../../api/records.ts";
import { rewindPlanning } from "../../api/takeback.ts";
import { ChatField } from "../../parts/chat/ChatField.tsx";
import { SessionDot } from "../../parts/chat/SessionDot.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { chatPath } from "../../parts/taskPaths.ts";
import { useLoad, usePolled } from "../../parts/useLoad.ts";
import { labelOf, loadMarks } from "../../state/marks.ts";
import { agentName } from "../sessions/states.ts";
import { ChatCalls } from "./ChatCalls.tsx";
import { ChatFlow } from "./ChatFlow.tsx";
import { ChatOutline } from "./ChatOutline.tsx";
import { NameCard } from "./NameCard.tsx";
import { PlanningHead } from "./PlanningHead.tsx";
import { PreferenceCard } from "./PreferenceCard.tsx";
import { draftOf, POINT_DRAFTS, type PointDrafts } from "./pointDrafts.ts";
import { Recorded } from "./Recorded.tsx";
import { ROADMAP_CARD, RoadmapCard } from "./RoadmapCard.tsx";
import { useDebug } from "./useDebug.ts";
import { viewOf } from "./view.ts";
import { WorkingTurn } from "./WorkingTurn.tsx";

const POLL_MS = 2000;
type Sheet = "outline" | "recorded";

async function readRecords(project: string, ids: readonly string[]) {
  const shown = await Promise.all(ids.map((id) => showRecord(project, id)));
  return new Map(shown.map((each) => [each.level1.id, each]));
}
const NONE: ReadonlyMap<string, Shown> = new Map();

// A project's chat, where its work begins: the chat in the middle, its outline on the left, and
// what it recorded on the right. On a narrow screen the two sides open as sheets.
interface Props {
  readonly project: string;
  // The row that chooses another project's chat, while all projects show.
  readonly chooser?: ComponentChildren;
  // The part or subpart whose planning chat this is; without it the project's chat.
  readonly thread?: string;
}
export function ChatScreen({ project, chooser, thread = undefined }: Props) {
  const of = thread ?? null;
  const loaded = usePolled(
    () => readChat(project),
    [project],
    POLL_MS,
    true,
    "The chat did not load",
  );
  const options = useLoad(readOptions, []);
  const debug = useDebug(project, options.data?.debug === true);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [calls, setCalls] = useRemembered("calls", false);
  const [roadmapOpen, setRoadmapOpen] = useRemembered("roadmap/open", false);
  const [picked, setPicked] = useState<string | null>(null);
  const [, setDraft] = useRemembered("draft/chat", "");
  const [, setPointDrafts] = useRemembered<PointDrafts>(POINT_DRAFTS, {});
  const read = loaded.data?.project === project ? loaded.data : null;
  // A rename gave the project a new name, and with it every address of it.
  const moved = loaded.data?.movedFrom === project ? loaded.data.project : null;
  useEffect(() => {
    if (moved) location.replace(location.pathname.replaceAll(project, moved));
  }, [moved, project]);
  const chat = useMemo(() => read && viewOf(read, of), [read, of]);
  const ids = chat?.items.flatMap((item) => (item.kind === "record" ? [item.record] : [])) ?? [];
  // A record's check confirms it a moment after its line shows, with no entry of its own in the
  // chat, so the records are read again with every entry and once more when the turn has ended.
  const records = useLoad(
    () => readRecords(project, ids),
    [project, ids.join(), read?.events.length, read?.state],
    "The records did not load",
  );
  if (loaded.error) return <Failure of={loaded} page />;
  if (!chat) return null;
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
  // Opens a record beside the chat, with its line in the chat and its row beside it both in view.
  const pick = (item: string | null) => {
    setPicked(item);
    if (!item) return;
    setSheet("recorded");
    const show = (id: string) =>
      document.getElementById(id)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    show(item);
    requestAnimationFrame(() => show(`beside-${item}`));
  };
  // Goes back to just before one of her entries, and hands her what she had written there.
  const rewind = async (item: string) => {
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
    setPicked(null);
    changed();
  };
  const toggle = (which: Sheet) => setSheet(sheet === which ? null : which);
  const cards = chat.items.filter((item) => item.kind === "record" && !item.replaced).length;
  return (
    <section class="screen chat-screen" data-sheet={sheet ?? undefined}>
      <header class="chat-head">
        {of === null ? (
          <>
            <h1>{labelOf(project)}</h1>
            <span class="meta">Project chat · {agentName(chat.agent)}</span>
          </>
        ) : (
          <>
            <h1>Planning “{chat.planning.names.get(of) ?? of}”</h1>
            <span class="meta">
              <Link href={chatPath(project)}>{labelOf(project)}</Link> · Planning chat ·{" "}
              {agentName(chat.agent)}
            </span>
          </>
        )}
        <SessionDot state={chat.state} words={chat.state === "asks" ? chat.status : undefined} />
        <button
          type="button"
          class="chat-calls-switch"
          aria-pressed={calls}
          onClick={() => setCalls(!calls)}
        >
          <Braces size={15} aria-hidden="true" />
          Calls
        </button>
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
            aria-label={cards > 0 ? `Recorded, ${count(cards, "record")}` : undefined}
            onClick={() => toggle("recorded")}
          >
            <NotebookPen size={15} aria-hidden="true" />
            Recorded {cards > 0 && <strong>{cards}</strong>}
          </button>
        </span>
        {chooser && <div class="chat-chooser">{chooser}</div>}
        {read?.unsaved && (
          <p class="error chat-unsaved" role="alert">
            This chat is not saved. Anything written since the last save is lost if the prototype
            restarts. Copy what you need to keep.
          </p>
        )}
      </header>
      <aside class="chat-side chat-outline" aria-label="Outline of the chat">
        <ChatOutline chat={chat} onGo={goTo} />
      </aside>
      <div class="chat-middle">
        {calls && read ? (
          <ChatCalls chat={read} />
        ) : (
          <ChatFlow
            chat={chat}
            records={records.data ?? NONE}
            picked={picked}
            onPick={pick}
            onChanged={changed}
            onRewind={rewind}
            debug={debug}
            head={
              of !== null ? <PlanningHead chat={chat} of={of} onChanged={changed} /> : undefined
            }
            onRoadmap={() => {
              setRoadmapOpen(true);
              document.getElementById(ROADMAP_CARD)?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        )}
        {of === null && (
          <>
            <NameCard chat={chat} onChanged={changed} pinned />
            <PreferenceCard chat={chat} onChanged={changed} pinned />
            <RoadmapCard
              chat={chat}
              onChanged={changed}
              pinned={{ open: roadmapOpen, onOpen: setRoadmapOpen }}
            />
          </>
        )}
        {chat.state === "working" && <WorkingTurn chat={chat} />}
        <ChatField
          who={agentName(chat.agent)}
          working={chat.state === "working"}
          onSend={async (text) => {
            await sayInChat(project, text, of);
            loaded.reload();
          }}
          onStop={async () => {
            await stopTurn(project, of);
            loaded.reload();
          }}
        />
      </div>
      <aside class="chat-side chat-recorded" aria-label="What the chat recorded">
        {of === null && (
          <>
            <NameCard chat={chat} onChanged={changed} />
            <PreferenceCard chat={chat} onChanged={changed} />
            <RoadmapCard chat={chat} onChanged={changed} />
          </>
        )}
        <Recorded
          chat={chat}
          records={records.data ?? NONE}
          picked={picked}
          onPick={pick}
          onGo={goTo}
          onChanged={changed}
        />
      </aside>
      {sheet && (
        <button
          type="button"
          class="sheet-shade"
          aria-label="Close the side panel"
          onClick={() => setSheet(null)}
        />
      )}
    </section>
  );
}
