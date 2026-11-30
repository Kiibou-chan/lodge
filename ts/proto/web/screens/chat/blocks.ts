import type { ChatView, Recorded } from "./view.ts";

type Item = ChatView["items"][number];
// Records the session wrote down one after another, shown as one block.
interface RecordBlock {
  readonly kind: "records";
  readonly id: string;
  readonly items: readonly Recorded[];
}

// The chat's items in order, with neighbouring records gathered into one block.
export function blocksOf(
  items: readonly Item[],
): readonly (Exclude<Item, Recorded> | RecordBlock)[] {
  const blocks: (Exclude<Item, Recorded> | { kind: "records"; id: string; items: Recorded[] })[] =
    [];
  for (const item of items) {
    if (item.kind !== "record") {
      blocks.push(item);
      continue;
    }
    const last = blocks.at(-1);
    if (last?.kind === "records") last.items.push(item);
    else blocks.push({ kind: "records", id: `block-${item.id}`, items: [item] });
  }
  return blocks;
}
