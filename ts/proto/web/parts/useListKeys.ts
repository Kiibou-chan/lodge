import { useEffect } from "preact/hooks";

const inField = (target: EventTarget | null) =>
  target instanceof HTMLElement && ["TEXTAREA", "INPUT", "SELECT"].includes(target.tagName);

// J and K, or the arrows, move through the list; Escape leaves the open item.
export function useListKeys(move: (by: 1 | -1) => void, leave: () => void): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape") {
        if (inField(event.target)) (event.target as HTMLElement).blur();
        else leave();
        return;
      }
      if (inField(event.target)) return;
      if (event.key === "j" || event.key === "ArrowDown") move(1);
      else if (event.key === "k" || event.key === "ArrowUp") move(-1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
}
