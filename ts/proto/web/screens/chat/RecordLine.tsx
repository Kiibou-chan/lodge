import { useRef } from "preact/hooks";
import type { Recorded } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";
import { standingOf } from "./standing.ts";

interface Props {
  readonly item: Recorded;
  // The record as the server shows it, once read.
  readonly shown: Shown | undefined;
  readonly picked: boolean;
  readonly onPick: () => void;
  // A `ref` that reports the line as seen once it shows.
  readonly watch: ((element: Element | null) => void) | null;
}
// A record where it came up in the chat, as one line: its title, and a few words only while it
// does not stand. The record itself opens beside the chat.
export function RecordLine({ item, shown, picked, onPick, watch }: Props) {
  // New for as long as the page stays open, so that the mark does not vanish under her eyes.
  const fresh = useRef(!item.seen).current;
  const standing = standingOf(item, shown);
  return (
    <button
      type="button"
      id={item.id}
      ref={watch}
      class="record-line"
      data-tone={standing.tone}
      aria-pressed={picked}
      onClick={onPick}
    >
      <standing.icon size={14} aria-label={standing.title} />
      <span>{shown?.level1.title ?? ""}</span>
      {standing.note && <span class="meta">{standing.note}</span>}
      {fresh && <span class="fresh">New</span>}
    </button>
  );
}
