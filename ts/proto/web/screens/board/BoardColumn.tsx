import type { ComponentChildren } from "preact";

interface Props {
  readonly step: string;
  readonly count: number;
  readonly folded: boolean;
  readonly onFold: () => void;
  readonly children: ComponentChildren;
}
// One step of the board; folded, it keeps its name and its count and gives its width away.
export function BoardColumn({ step, count, folded, onFold, children }: Props) {
  return (
    <section class="board-column" data-folded={folded ? "" : undefined}>
      <h2>
        <button
          type="button"
          aria-expanded={!folded}
          title={folded ? `Show ${step}` : `Fold ${step}`}
          onClick={onFold}
        >
          <span class="column-name">{step}</span>
          <span class="count">{count}</span>
        </button>
      </h2>
      {!folded && <div class="column-cards">{children}</div>}
    </section>
  );
}
