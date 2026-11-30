import { ChevronDown, ChevronRight } from "lucide-preact";
import type { WaitingItem } from "../../api/types.ts";
import { Age } from "../../parts/Age.tsx";
import { itemKey } from "./kinds.ts";
import { type Group, SHORT } from "./needs.ts";
import { WaitingRow } from "./WaitingRow.tsx";

interface Props {
  readonly group: Group;
  readonly shown: readonly WaitingItem[];
  readonly folded: boolean;
  readonly open: WaitingItem | null;
  readonly onFold: () => void;
  // Shows the whole group, or its first few items again.
  readonly onLength: () => void;
}
// One need's items under a heading that says how many there are and how long the oldest has
// waited, so that a folded group still tells how pressing it is.
export function NeedGroup({ group, shown, folded, open, onFold, onLength }: Props) {
  const { need, items } = group;
  const rest = items.length - shown.length;
  const Chevron = folded ? ChevronRight : ChevronDown;
  return (
    <section class="need">
      <h2>
        <button type="button" aria-expanded={!folded} onClick={onFold}>
          <Chevron size={15} aria-hidden="true" />
          <span class="need-title">{need.title}</span>
          <span class="need-facts">
            {items.length} · oldest {items[0] && <Age at={items[0].at} />}
          </span>
        </button>
      </h2>
      {!folded && (
        <ol class="rows">
          {shown.map((item) => (
            <WaitingRow key={itemKey(item)} item={item} active={item === open} />
          ))}
        </ol>
      )}
      {!folded && items.length > SHORT && (
        <button type="button" class="need-more" onClick={onLength}>
          {rest > 0 ? `${rest} more` : "Show fewer"}
        </button>
      )}
    </section>
  );
}
