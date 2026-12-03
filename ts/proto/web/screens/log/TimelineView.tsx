import { useState } from "preact/hooks";
import { undoEntry } from "../../api/log.ts";
import type { TakeBackTarget } from "../../api/takeback.ts";
import { type GoBack, readTimeline } from "../../api/timeline.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { stamp } from "../../parts/stamp.ts";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { GoBackDialog } from "./GoBackDialog.tsx";
import { type Picked, TimelineStrip } from "./TimelineStrip.tsx";

const WHO = { person: "You", session: "Session" } as const;

function Legend() {
  return (
    <ul class="lane-legend strip-legend" aria-label="What the marks mean">
      <li>
        <span class="strip-key strip-person" /> Done by you
      </li>
      <li>
        <span class="strip-key strip-session" /> Done by a session
      </li>
      <li>
        <span class="strip-key strip-big" /> A session's turn of several changes
      </li>
      <li>
        <span class="strip-key strip-gone" /> Taken back
      </li>
      <li>
        <span class="strip-key strip-flag-key" /> A point you can go back to
      </li>
    </ul>
  );
}

// The log along a line of time: an entry or a point picked on it opens below, with how it is
// taken back, and taking back first shows the tree of what goes with it.
export function TimelineView({ project }: { readonly project: string }) {
  const loaded = useLoad(() => readTimeline(project), [project], "The log did not load");
  const [picked, setPicked] = useState<Picked>(null);
  const [asking, setAsking] = useState<GoBack | null>(null);
  const undo = useAction("The entry was not undone");
  if (loaded.error) return <Failure of={loaded} page />;
  const data = loaded.data;
  if (!data) return null;
  if (data.entries.length === 0 && data.back.length === 0)
    return (
      <p class="empty">
        Changes to the roadmap, records, and answers to proposals show on a line of time here once
        there are any.
      </p>
    );
  const entry = picked?.kind === "entry" ? data.entries.find((e) => e.id === picked.id) : undefined;
  const point = picked?.kind === "back" ? data.back.find((p) => p.id === picked.id) : undefined;
  const takeButton = (target: TakeBackTarget | null) =>
    target && <Button onClick={() => setAsking(target)}>Take back</Button>;
  return (
    <div class="timeline">
      <Legend />
      <TimelineStrip entries={data.entries} back={data.back} picked={picked} onPick={setPicked} />
      {!entry && !point && (
        <p class="meta strip-hint">Pick a mark to see what changed and to take it back.</p>
      )}
      {entry && (
        <section class="bar-detail" aria-label="The picked entry">
          <header>
            {WHO[entry.by]}
            <span class="meta">{stamp(entry.at)}</span>
          </header>
          <p class={entry.gone ? "strip-gone-text" : undefined}>{entry.text}</p>
          {entry.gone && <p class="meta">This was taken back.</p>}
          {entry.changes.length > 0 && (
            <ul class="timeline-changes">
              {entry.changes.map((change) => (
                <li key={change.id}>
                  <span>{change.text}</span>
                  {takeButton(change.target)}
                </li>
              ))}
            </ul>
          )}
          <div class="bar-acts">
            {takeButton(entry.target)}
            {entry.undo && (
              <Button
                disabled={undo.pending}
                onClick={() =>
                  void undo.run(async () => {
                    await undoEntry(project, entry.id);
                    loaded.reload();
                  })
                }
              >
                Undo
              </Button>
            )}
            <Failure of={undo} />
          </div>
        </section>
      )}
      {point && (
        <section class="bar-detail" aria-label="The picked point">
          <header>
            {point.chat}
            <span class="meta">{stamp(point.at)}</span>
          </header>
          <p>{point.text}</p>
          <div class="bar-acts">
            <Button
              onClick={() =>
                setAsking(
                  point.thread === null
                    ? { kind: "chat", to: point.id }
                    : { kind: "rewind", thread: point.thread, from: point.id },
                )
              }
            >
              Take back to here
            </Button>
          </div>
        </section>
      )}
      {asking && (
        <GoBackDialog
          project={project}
          what={asking}
          onClose={() => setAsking(null)}
          onDone={() => {
            setPicked(null);
            loaded.reload();
          }}
        />
      )}
    </div>
  );
}
