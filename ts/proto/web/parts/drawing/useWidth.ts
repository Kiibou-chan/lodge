import { useEffect, useRef, useState } from "preact/hooks";

// The width an element has on the page, read again whenever it changes.
export function useWidth<T extends HTMLElement>(start = 720) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(start);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}
