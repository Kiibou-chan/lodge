import { useEffect, useState } from "preact/hooks";
import { readDebug, type Traced } from "../../api/debug.ts";

const POLL_MS = 2000;
const NONE: readonly Traced[] = [];

// What the models did for a project's chat, read while `on` and added to as more happens; null
// while it is off.
export function useDebug(project: string, on: boolean): readonly Traced[] | null {
  const [entries, setEntries] = useState(NONE);
  useEffect(() => {
    if (!on) return;
    let current = true;
    let next = 0;
    setEntries(NONE);
    let busy = false;
    const read = async () => {
      if (busy) return;
      busy = true;
      const more = await readDebug(project, next).catch(() => null);
      busy = false;
      if (!current || !more || more.entries.length === 0) return;
      next = more.next;
      setEntries((before) => [...before, ...more.entries]);
    };
    void read();
    const timer = setInterval(() => void read(), POLL_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [project, on]);
  return on ? entries : null;
}
