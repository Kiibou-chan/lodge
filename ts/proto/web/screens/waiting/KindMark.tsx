import type { WaitingItem } from "../../api/types.ts";
import { KINDS, kindLabel } from "./kinds.ts";

export function KindMark({ item }: { readonly item: WaitingItem }) {
  const kind = KINDS[item.kind];
  return (
    <span class="kind" data-tone={kind.tone}>
      <kind.icon size={14} aria-hidden="true" />
      {kindLabel(item)}
    </span>
  );
}
