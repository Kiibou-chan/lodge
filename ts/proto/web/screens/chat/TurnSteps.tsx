import type { Chat } from "../../api/chat.ts";
import { count } from "../../parts/count.ts";
import { elapsed } from "../../parts/elapsed.ts";
import { Fold } from "../../parts/Fold.tsx";
import { type TurnRow, turnRows } from "./turnRows.ts";

// How many of the latest steps show without unfolding the earlier ones.
const LATEST = 3;

function Rows({ rows }: { readonly rows: readonly TurnRow[] }) {
  return (
    <ol class="turn-steps" aria-live="off">
      {rows.map((row, index) => (
        <li key={index} class="turn-step" data-now={row.now}>
          <span class="turn-mark" aria-hidden="true">
            {row.now ? "●" : "✓"}
          </span>
          <span class="turn-text">
            {row.text}
            {row.target && <span class="turn-target">: “{row.target}”</span>}
          </span>
          <span class="turn-time">{elapsed(row.ms)}</span>
        </li>
      ))}
    </ol>
  );
}

// What the turn that runs has done so far and is doing now, each line with its time. Only the
// latest steps show; the earlier ones are folded into one line that opens, and stays as she
// left it.
export function TurnSteps({
  turn,
  status,
  now,
}: {
  readonly turn: NonNullable<Chat["turn"]>;
  readonly status: string;
  readonly now: number;
}) {
  const rows = turnRows(turn, status, now);
  const earlier = rows.slice(0, -LATEST);
  return (
    <>
      {earlier.length > 0 && (
        <Fold name="turn-steps" class="turn-earlier">
          <summary>{count(earlier.length, "earlier step")}</summary>
          <Rows rows={earlier} />
        </Fold>
      )}
      <Rows rows={rows.slice(-LATEST)} />
    </>
  );
}
