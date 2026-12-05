import { Fragment } from "preact";
import type { Chat } from "../../api/chat.ts";
import { count } from "../../parts/count.ts";
import { elapsed } from "../../parts/elapsed.ts";
import { Fold } from "../../parts/Fold.tsx";
import { Refs } from "../../parts/Refs.tsx";
import { type TurnRow, turnRows } from "./turnRows.ts";

// How many of the latest steps show without unfolding the earlier ones.
const LATEST = 3;

interface Named {
  readonly project: string;
  // The names of the project's parts, by their IDs.
  readonly parts: ReadonlyMap<string, string>;
}
// What a line's calls were about: a part by its name, a record by its title, any other text in
// quotes.
function Targets({ targets, project, parts }: Named & { readonly targets: readonly string[] }) {
  const each = targets.flatMap((target) => {
    const ids = target.split(", ");
    return ids.every((id) => ID.test(id)) ? ids : [target];
  });
  return (
    <span class="turn-target">
      {each.map((target, at) => (
        <Fragment key={target}>
          {at === 0 ? " " : at === each.length - 1 ? ", and " : ", "}
          {ID.test(target) ? (
            <Refs project={project} text={target} parts={parts} />
          ) : (
            <>“{target}”</>
          )}
        </Fragment>
      ))}
    </span>
  );
}
const ID = /^(c-\d{3,}|[dsk]-[0-9a-z]{6})$/u;

function Rows({ rows, ...named }: Named & { readonly rows: readonly TurnRow[] }) {
  return (
    <ol class="turn-steps" aria-live="off">
      {rows.map((row, index) => (
        <li key={index} class="turn-step" data-now={row.now}>
          <span class="turn-mark" aria-hidden="true">
            {row.now ? "●" : "✓"}
          </span>
          <span class="turn-text">
            {row.text}
            {row.targets.length > 0 && <Targets targets={row.targets} {...named} />}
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
  ...named
}: Named & {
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
          <Rows rows={earlier} {...named} />
        </Fold>
      )}
      <Rows rows={rows.slice(-LATEST)} {...named} />
    </>
  );
}
