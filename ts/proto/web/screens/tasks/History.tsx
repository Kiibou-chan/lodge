import type { Move } from "../../api/tasks.ts";
import { Age } from "../../parts/Age.tsx";

// The moves of a task between steps, newest first.
export function History({ moves }: { readonly moves: readonly Move[] }) {
  return (
    <section>
      <h3>History</h3>
      <ol class="moves">
        {[...moves].reverse().map((move) => (
          <li key={move.seq}>
            <span>
              {move.from ? `${move.from} → ${move.to}` : `started at ${move.to}`}
              <span class="meta">
                {" "}
                · {move.by}
                {move.from && ` · ${move.basis}`} · <Age at={move.at} />
              </span>
            </span>
            {move.reason && <p class="message-text">{move.reason}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
