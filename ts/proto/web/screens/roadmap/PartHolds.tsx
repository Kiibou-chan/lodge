import { ArrowRightLeft } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import { Button } from "../../parts/Button.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { chatPath } from "../../parts/taskPaths.ts";
import type { Held, Point } from "../chat/view.ts";

// A part a record or an open point can be moved to.
interface Target {
  readonly id: string;
  readonly name: string;
}
// What moving records and open points between parts needs.
export interface Placing {
  readonly targets: readonly Target[];
  readonly busy: boolean;
  // Puts a record or an open point into a part, or out of every part.
  readonly place: (item: string, part: string | null) => void;
  // Takes up a point that waits for its part's plan, so that the chat asks it now.
  readonly takeUp: (point: string) => void;
}
interface Props {
  readonly project: string;
  readonly records: readonly Held[];
  // Open points that are not settled.
  readonly points: readonly Point[];
  // The part these belong to; null where they belong to none.
  readonly part: string | null;
  readonly placing: Placing;
}
const NONE = "none";

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section>
      <h3 class="label">{title}</h3>
      {children}
    </section>
  );
}
// The menu that moves one record or open point to another part.
function MoveTo({
  item,
  about,
  part,
  placing,
}: Pick<Props, "part" | "placing"> & {
  readonly item: string;
  readonly about: string;
}) {
  const targets = placing.targets.filter((each) => each.id !== part);
  if (targets.length === 0 && part === null) return null;
  return (
    <label class="move-to" title="Move to part">
      <ArrowRightLeft size={14} aria-hidden="true" />
      <select
        aria-label={`Move to part: “${about}”`}
        disabled={placing.busy}
        value=""
        onChange={(event) => {
          const to = event.currentTarget.value;
          if (to !== "") placing.place(item, to === NONE ? null : to);
        }}
      >
        <option value="">Move to part…</option>
        {targets.map((each) => (
          <option key={each.id} value={each.id}>
            {each.name}
          </option>
        ))}
        {part !== null && <option value={NONE}>No part</option>}
      </select>
    </label>
  );
}

// The other parts a record belongs to as well, seen from one of its parts.
function Shared({ record, part, placing }: Pick<Props, "part" | "placing"> & { record: Held }) {
  const names = [record.part, ...record.also]
    .filter((each) => each !== part)
    .flatMap((each) => placing.targets.find((target) => target.id === each)?.name ?? []);
  if (names.length === 0) return null;
  return <span class="meta"> · Also in {names.map((name) => `“${name}”`).join(" and ")}</span>;
}

// The records and the open points of the chat that belong to one part, or to none, each with a
// menu that moves it to another part.
export function PartHolds({ project, records, points, part, placing }: Props) {
  return (
    <>
      {records.length > 0 && (
        <Section title={`Recorded · ${records.length}`}>
          <ul class="part-refs">
            {records.map((each) => (
              <li key={each.key} class="hold">
                <span>
                  <Ref project={project} id={each.key} title={each.title} />
                  {each.of !== null && <span class="meta"> · {each.of}</span>}
                  <Shared record={each} part={part} placing={placing} />
                </span>
                <MoveTo item={each.key} about={each.title} part={part} placing={placing} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {points.length > 0 && (
        <Section title={`Open points · ${points.length}`}>
          <ul class="part-points">
            {points.map((point) => (
              <li key={point.id} class="hold">
                <span>
                  {point.text}
                  {point.answer !== null && <span class="meta"> · Answered, not recorded yet</span>}
                  {point.waits && <span class="meta"> · Asked when this part is planned</span>}
                </span>
                {point.waits && (
                  <Button disabled={placing.busy} onClick={() => placing.takeUp(point.id)}>
                    Ask now
                  </Button>
                )}
                <MoveTo item={point.id} about={point.text} part={part} placing={placing} />
              </li>
            ))}
          </ul>
          {points.some((point) => !point.waits) && (
            <Link class="meta" href={chatPath(project)}>
              {points.filter((point) => !point.waits).length === 1
                ? "Answer the open point in the chat"
                : "Answer the open points in the chat"}
            </Link>
          )}
        </Section>
      )}
    </>
  );
}
