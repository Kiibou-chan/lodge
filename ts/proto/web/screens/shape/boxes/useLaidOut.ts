import { useEffect, useState } from "preact/hooks";
import { type Box, type Laid, type Link, layOut } from "./layout.ts";

// The room's width is taken in steps of this, so that a small change of the window does not lay
// the drawing out again.
const ROOM_STEP = 80;
// The height a wrapped drawing aims at, as a share of the window's.
const BAND = 0.7;
// elkjs wraps to a drawing narrower than the ratio it is given, so it is given several wider ones.
const WIDER = [1, 1.6, 2.5];

// Laid out in one row of columns, and where that is wider than the room, again with the columns
// wrapped into bands for the room's proportions: of the wrapped ones that fit the room, the least
// tall is kept, else the narrowest of all.
async function fitted(boxes: readonly Box[], links: readonly Link[], room: number | null) {
  const flat = await layOut(boxes, links);
  if (room === null || flat.width <= room) return flat;
  const ratio = room / Math.max(320, window.innerHeight * BAND);
  const wrapped = await Promise.all(WIDER.map((by) => layOut(boxes, links, ratio * by)));
  const fits = wrapped.filter((each) => each.width <= room);
  const pool = fits.length > 0 ? fits : [...wrapped, flat];
  const by = fits.length > 0 ? (each: Laid) => each.height : (each: Laid) => each.width;
  return pool.reduce((best, each) => (by(each) < by(best) ? each : best));
}

// The layout of the boxes and lines, null while it is worked out; a late layout of earlier boxes
// is dropped. Given the room it has across, a drawing wider than it is wrapped.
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
