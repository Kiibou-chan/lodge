import type { ChatView, Named, Recorded } from "./view.ts";

type Item = ChatView["items"][number];
// Records the session wrote down one after another, or parts it named one after another, shown
// as one block. What it wrote from the person's words and what it concluded itself stand apart.
type Block =
  | { readonly kind: "records"; readonly id: string; readonly items: readonly Recorded[] }
  | { readonly kind: "assumed"; readonly id: string; readonly items: readonly Recorded[] }
  | { readonly kind: "parts"; readonly id: string; readonly items: readonly Named[] };
type Loose = Exclude<Item, Recorded | Named>;

// The chat's items in order, with neighbouring records and neighbouring parts each gathered
// into one block. Of neighbouring records, those in her words come first, and those the session
// concluded follow as one block of their own.
export function blocksOf(items: readonly Item[]): readonly (Loose | Block)[] {
  const blocks: (Loose | Block)[] = [];
  for (const item of items) {
    const last = blocks.at(-1);
    const before = blocks.at(-2);
    if (item.kind === "record" && item.basis === "inferred") {
      if (last?.kind === "assumed") (last.items as Recorded[]).push(item);
      else blocks.push({ kind: "assumed", id: `assumed-${item.id}`, items: [item] });
    } else if (item.kind === "record") {
      if (last?.kind === "records") (last.items as Recorded[]).push(item);
      else if (last?.kind === "assumed" && before?.kind === "records")
        (before.items as Recorded[]).push(item);
      else if (last?.kind === "assumed")
        blocks.splice(-1, 0, { kind: "records", id: `block-${item.id}`, items: [item] });
      else blocks.push({ kind: "records", id: `block-${item.id}`, items: [item] });
    } else if (item.kind === "part") {
      if (last?.kind === "parts") (last.items as Named[]).push(item);
      else blocks.push({ kind: "parts", id: `block-${item.id}`, items: [item] });
    } else blocks.push(item);
  }
  return blocks;
}
