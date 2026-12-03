import { useEffect, useState } from "preact/hooks";
import { type Box, type Laid, type Link, layOut } from "./layout.ts";

// The layout of the boxes and lines, null while it is worked out; a late layout of earlier boxes
// is dropped.
export function useLaidOut(boxes: readonly Box[], links: readonly Link[]) {
  const [laid, setLaid] = useState<Laid | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify([boxes, links]);
  useEffect(() => {
    let current = true;
    layOut(boxes, links).then(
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
