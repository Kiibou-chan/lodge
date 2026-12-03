import type { RefObject } from "preact";
import { useEffect, useState } from "preact/hooks";

// The width in pixels of the element `ref` holds, read again whenever it changes.
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const seen = new ResizeObserver(() => setWidth(element.clientWidth));
    seen.observe(element);
    setWidth(element.clientWidth);
    return () => seen.disconnect();
  }, [ref.current]);
  return width;
}
