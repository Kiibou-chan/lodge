import { readChat } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";
import { Age } from "../../parts/Age.tsx";
import { RecordLink } from "../../parts/RecordLink.tsx";
import { useLoad } from "../../parts/useLoad.ts";
import { type Station, wayOf } from "./way.ts";

const WHO = { person: "By you", session: "By the session" } as const;

function StationBody({ project, station }: { project: string; station: Station }) {
  switch (station.kind) {
    case "words":
      return (
        <>
          <span class="label">Your words</span>
          <blockquote>{station.text}</blockquote>
          <span class="meta">
            {station.at === null ? (
              "Kept with the record; not found in the chat."
            ) : (
              <>
                In the chat, <Age at={station.at} ago />
              </>
            )}
          </span>
        </>
      );
    case "no-words":
      return (
        <>
          <span class="label">Your words</span>
          <span class="meta">None: the session wrote it from what it read.</span>
        </>
      );
    case "first":
      return (
        <>
          <span class="label">As first written</span>
          <strong>{station.title}</strong>
          {station.text !== "" && <span>{station.text}</span>}
          <span class="meta">
            By the session, <Age at={station.at} ago />
            {station.instead !== null && (
              <>
                , in place of{" "}
                <RecordLink project={project} id={station.instead}>
                  an earlier record
                </RecordLink>
              </>
            )}
          </span>
        </>
      );
    case "not-kept":
      return (
        <>
          <span class="label">As first written</span>
          <span class="meta">Not kept: no chat of this project wrote it.</span>
        </>
      );
    case "change":
      return (
        <>
          <span class="label">
            {WHO[station.by]}
            {station.fromAnswer && ", from your answer"}
          </span>
          {station.record === null ? (
            <span>{station.text}</span>
          ) : (
            <RecordLink project={project} id={station.record}>
              {station.text}
            </RecordLink>
          )}
          <Age at={station.at} ago />
        </>
      );
  }
}

// A record's way from her words to what it backs now, as a trail left to right.
export function RecordWay({ project, shown }: { readonly project: string; readonly shown: Shown }) {
  // A project made outside the chats has no chat to read; its way is the store's alone.
  const chat = useLoad(() => readChat(project).catch(() => ({ events: [] })), [project]);
  if (chat.data === null) return null;
  const way = wayOf(chat.data.events, shown.level1.id, shown.level3.quote?.text ?? null);
  return (
    <section class="record-way" aria-label="How it came to be">
      <h3 class="label">How it came to be</h3>
      <ol>
        {way.stations.map((station, at) => (
          <li key={at} data-kind={station.kind}>
            <StationBody project={project} station={station} />
          </li>
        ))}
        <li data-kind="backs">
          <span class="label">Backs now</span>
          {way.backs.length === 0 ? (
            <span class="meta">Nothing yet.</span>
          ) : (
            <ul>
              {way.backs.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </li>
      </ol>
    </section>
  );
}
