import type { Chat } from "../../api/chat.ts";
import { elapsed } from "../../parts/elapsed.ts";
import { turnRows } from "./turnRows.ts";

// What the turn that runs has done so far and is doing now, each line with its time.
export function TurnSteps({
  turn,
  status,
  now,
}: {
  readonly turn: NonNullable<Chat["turn"]>;
  readonly status: string;
  readonly now: number;
}) {
  return (
    <ol class="turn-steps" aria-live="off">
      {turnRows(turn, status, now).map((row, index) => (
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
