import { useEffect, useState } from "preact/hooks";
import { inBands } from "./bands.ts";
import { type Box, type Laid, type Link, layOut } from "./layout.ts";

// The room's width is taken in steps of this, so that a small change of the window does not lay
// the drawing out again.
const ROOM_STEP = 80;

// Laid out in one row of columns, and where that is wider than the room, in bands of columns one
// under another.
async function fitted(boxes: readonly Box[], links: readonly Link[], room: number | null) {
  const flat = await layOut(boxes, links);
  if (room === null || flat.width <= room) return flat;
  return inBands(boxes, links, room);
}

// The layout of the boxes and lines, null while it is worked out; a late layout of earlier boxes
// is dropped. Given the room it has across, a drawing wider than it is laid out in bands.
export function useLaidOut(boxes: readonly Box[], links: readonly Link[], room?: number) {
  const [laid, setLaid] = useState<Laid | null>(null);
  const [error, setError] = useState<string | null>(null);
  const across =
    room === undefined || room <= 0
      ? null
      : Math.max(ROOM_STEP, Math.floor(room / ROOM_STEP) * ROOM_STEP);
  const key = JSON.stringify([boxes, links, across]);
  useEffect(() => {
    let current = true;
    fitted(boxes, links, across).then(
      (made) => {
        if (current) setLaid(made);
      },
      (caught: unknown) => {
        if (current) setError(caught instanceof Error ? caught.message : String(caught));
      },
    );
    return () => {
      current = false;
    };
  }, [key]);
  return { laid, error };
}
