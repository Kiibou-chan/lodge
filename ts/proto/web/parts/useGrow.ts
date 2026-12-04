import type { RefObject } from "preact";
import { useLayoutEffect } from "preact/hooks";

// Keeps a text field as tall as what is written in it, so the whole text shows wrapped. With
// `most`, it grows to that many lines and scrolls from there, marked as `overflowing`. A field
// that is not shown has no height to measure, so it is measured again once its width changes,
// which is also when its text wraps anew.
export function useGrow(field: RefObject<HTMLTextAreaElement | null>, text: string, most?: number) {
  useLayoutEffect(() => {
    const box = field.current;
    if (!box) return;
    const fit = () => {
      box.style.height = "auto";
      if (box.clientWidth === 0) return;
      const limit =
        most === undefined
          ? Number.POSITIVE_INFINITY
          : Number.parseFloat(getComputedStyle(box).lineHeight) * most;
      // The border is outside what the content's height counts.
      const edge = box.offsetHeight - box.clientHeight;
      box.style.height = `${Math.min(box.scrollHeight, limit) + edge}px`;
      box.classList.toggle("overflowing", box.scrollHeight > limit);
    };
    fit();
    let width = box.clientWidth;
    const watch = new ResizeObserver(() => {
      if (box.clientWidth === width) return;
      width = box.clientWidth;
      fit();
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, [field, text, most]);
}
