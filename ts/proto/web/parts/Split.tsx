import type { ComponentChildren } from "preact";

interface Props {
  readonly name: string;
  // Whether an item is open; at phone width the open item replaces the list.
  readonly open: boolean;
  readonly list: ComponentChildren;
  readonly detail: ComponentChildren;
}
// A list beside the item open from it.
export function Split({ name, open, list, detail }: Props) {
  return (
    <section class={`screen split ${name}${open ? " has-open" : ""}`}>
      <div class="list-pane">{list}</div>
      <div class="detail-pane">{detail}</div>
    </section>
  );
}
