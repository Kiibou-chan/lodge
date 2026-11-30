import { useEffect, useRef } from "preact/hooks";

// How much of a card has to show before it counts as seen.
const SHOWING = 0.6;
const SEND_MS = 800;

// Tells `onSeen` which of the watched elements came onto the screen, a few at a time; an element
// is named by its `id`.
export function useSeen(onSeen: (ids: readonly string[]) => void) {
  const send = useRef(onSeen);
  send.current = onSeen;
  const observer = useRef<IntersectionObserver | null>(null);
  useEffect(() => {
    const waiting = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const made = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          waiting.add(entry.target.id);
          made.unobserve(entry.target);
        }
        if (waiting.size === 0 || timer !== undefined) return;
        timer = setTimeout(() => {
          timer = undefined;
          send.current([...waiting]);
          waiting.clear();
        }, SEND_MS);
      },
      { threshold: SHOWING },
    );
    observer.current = made;
    return () => {
      clearTimeout(timer);
      made.disconnect();
    };
  }, []);
  // A `ref` for an element to watch.
  return (element: Element | null) => {
    if (element) observer.current?.observe(element);
  };
}
