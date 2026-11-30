import { useState } from "preact/hooks";

interface Over {
  readonly id: string;
  // Whether the dragged row would land after the row it is over.
  readonly after: boolean;
}
// Reordering a list by dragging a row at its grip. `onMove` gets the dragged row and the row it
// is to stand before, or null for the end.
export function useDragOrder(
  ids: readonly string[],
  onMove: (id: string, before: string | null) => void,
) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const end = () => {
    setDragged(null);
    setOver(null);
  };
  // The row the dragged one would stand before, were it dropped now.
  const target = (): string | null | undefined => {
    if (dragged === null || over === null) return undefined;
    const rest = ids.filter((id) => id !== dragged);
    const at = rest.indexOf(over.id) + (over.after ? 1 : 0);
    const before = rest[at] ?? null;
    // Dropped where it already stands.
    return before === (ids[ids.indexOf(dragged) + 1] ?? null) ? undefined : before;
  };
  return {
    // Where the row would land on this row: its `data-drop`.
    dropOn: (id: string) =>
      over?.id === id && id !== dragged && target() !== undefined
        ? over.after
          ? "after"
          : "before"
        : undefined,
    grip: (id: string) => ({
      draggable: true,
      onDragStart: (event: DragEvent) => {
        setDragged(id);
        const row = (event.currentTarget as HTMLElement).closest("li");
        if (event.dataTransfer && row) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setDragImage(row, 12, 12);
        }
      },
      onDragEnd: end,
    }),
    row: (id: string) => ({
      onDragOver: (event: DragEvent) => {
        if (dragged === null) return;
        event.preventDefault();
        const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
        const after = event.clientY > box.top + box.height / 2;
        if (over?.id !== id || over.after !== after) setOver({ id, after });
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        const before = target();
        if (dragged !== null && before !== undefined) onMove(dragged, before);
        end();
      },
    }),
  };
}
export type DragOrder = ReturnType<typeof useDragOrder>;
