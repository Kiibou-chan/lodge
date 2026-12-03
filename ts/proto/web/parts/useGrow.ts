import type { RefObject } from "preact";
import { useLayoutEffect } from "preact/hooks";

// Keeps a text field as tall as what is written in it, so the whole text shows wrapped. With
// `most`, it grows to that many lines and scrolls from there, marked as `overflowing`.
export function useGrow(field: RefObject<HTMLTextAreaElement | null>, text: string, most?: number) {
  useLayoutEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = "auto";
    const limit =
      most === undefined
        ? Number.POSITIVE_INFINITY
        : Number.parseFloat(getComputedStyle(box).lineHeight) * most;
    // The border is outside what the content's height counts.
    const edge = box.offsetHeight - box.clientHeight;
    box.style.height = `${Math.min(box.scrollHeight, limit) + edge}px`;
    box.classList.toggle("overflowing", box.scrollHeight > limit);
  }, [field, text, most]);
}
