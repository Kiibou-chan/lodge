import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, GripVertical } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import type { PartStanding } from "../../api/chat.ts";
import type { TaskGroup } from "../../api/tasks.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { sentence } from "../../parts/sentence.ts";
import { chatPath } from "../../parts/taskPaths.ts";
import { PlanCard } from "../board/PlanCard.tsx";
import { stepOf, type Views } from "../board/steps.ts";
import type { Part } from "../chat/parts.ts";
import type { Point, Recorded } from "../chat/view.ts";
import type { DragOrder } from "./useDragOrder.ts";

// What the person can do to a part from its row.
interface PartActs {
  readonly plan: () => void;
  readonly set: (state: PartStanding) => void;
  // Absent for the first and the last row, and for a part that is not on the list.
  readonly up?: (() => void) | undefined;
  readonly down?: (() => void) | undefined;
  readonly busy: boolean;
}
interface Props {
  readonly project: string;
  readonly part: Part;
  // Its place on the list; null for a part that is not on it.
  readonly number: number | null;
  readonly records: readonly Recorded[];
  // Its open points that are not settled.
  readonly points: readonly Point[];
  // Its plan with the plan's tasks, once one was created and read.
  readonly group: TaskGroup | undefined;
  readonly views: Views;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly drag: DragOrder | null;
  readonly acts: PartActs;
}

// How far a part is: waiting for the go, without a plan, or at its plan's step.
function standingOf({ part, group, views }: Pick<Props, "part" | "group" | "views">) {
  if (part.state === "proposed") return { text: "Proposed", done: false, tone: "start" };
  if (!group) return { text: "Not planned", done: true, tone: undefined };
  const step = stepOf(group.task, views);
  return { text: sentence(step), done: group.task.state === "done", tone: undefined };
}

function Section({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section>
      <h3 class="label">{title}</h3>
      {children}
    </section>
  );
}

// One part of the roadmap as a row: its place, its name, how far it is, and how much the chat
// settled and left open for it. Unfolded, it shows its plan, those records, and those points.
export function PartRow(props: Props) {
  const { project, part, number, records, points, group, views, open, onToggle, drag, acts } =
    props;
  const standing = standingOf(props);
  const Chevron = open ? ChevronDown : ChevronRight;
  const listed = part.state === "on" || part.state === "proposed";
  const bare = records.length + points.length === 0;
  // A check's findings belong to the proposal, and go with the person's answer to it.
  const checked = part.state === "proposed" ? part.notes : [];
  return (
    <li
      class="part"
      data-state={part.state}
      data-drop={drag?.dropOn(part.id)}
      {...(drag?.row(part.id) ?? {})}
    >
      <div class="part-head">
        {drag && (
          <span
            class="part-grip"
            title="Drag to reorder"
            role="img"
            aria-label="Drag to reorder"
            {...drag.grip(part.id)}
          >
            <GripVertical size={15} aria-hidden="true" />
          </span>
        )}
        {number !== null && <span class="part-number">{number}</span>}
        <button type="button" class="part-name" aria-expanded={open} onClick={onToggle}>
          <Chevron size={15} aria-hidden="true" />
          <span>{part.name}</span>
        </button>
        {part.mock && (
          <span class="tag" title="Its plan starts with a mock of the screen.">
            Needs a mock
          </span>
        )}
        <span class="meta part-counts">
          {[
            records.length > 0 && count(records.length, "record"),
            points.length > 0 && count(points.length, "open point"),
            bare && "No records or open points",
            checked.length > 0 && count(checked.length, "finding"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span
          class="step-chip"
          data-done={standing.done ? "" : undefined}
          data-tone={standing.tone}
        >
          {standing.text}
        </span>
      </div>
      {open && (
        <div class="part-body">
          {part.text !== "" && <p>{part.text}</p>}
          <PartNotes notes={checked} />
          {bare && (
            <p class="meta">
              Records and open points appear here once the chat adds them for this part.
            </p>
          )}
          {group ? (
            <PlanCard project={project} group={group} views={views} />
          ) : part.state === "proposed" ? (
            <p class="meta">
              The session proposed this part. It joins the roadmap once you answer the proposal.{" "}
              <Link href={chatPath(project)}>Open the chat</Link>
            </p>
          ) : (
            part.state === "on" && (
              <p class="part-plan">
                <Button variant="primary" disabled={acts.busy} onClick={acts.plan}>
                  Plan this part
                </Button>
                <span class="meta">
                  Creates a plan for this part. It waits at its first step, and nothing is built
                  before you move it on.
                </span>
              </p>
            )
          )}
          {records.length > 0 && (
            <Section title={`Recorded · ${records.length}`}>
              <ul class="part-refs">
                {records.map((each) => (
                  <li key={each.id}>
                    <Ref project={project} id={each.record} title={each.title} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {points.length > 0 && (
            <Section title={`Open points · ${points.length}`}>
              <ul class="part-points">
                {points.map((point) => (
                  <li key={point.id}>
                    {point.text}
                    {point.answer !== null && (
                      <span class="meta"> · Answered, not recorded yet</span>
                    )}
                  </li>
                ))}
              </ul>
              <Link class="meta" href={chatPath(project)}>
                {points.length === 1
                  ? "Answer this point in the chat"
                  : "Answer these points in the chat"}
              </Link>
            </Section>
          )}
          <div class="button-row part-acts">
            {acts.up && (
              <button
                type="button"
                class="icon-btn"
                aria-label="Move up"
                title="Move up"
                onClick={acts.up}
              >
                <ArrowUp size={15} aria-hidden="true" />
              </button>
            )}
            {acts.down && (
              <button
                type="button"
                class="icon-btn"
                aria-label="Move down"
                title="Move down"
                onClick={acts.down}
              >
                <ArrowDown size={15} aria-hidden="true" />
              </button>
            )}
            {listed ? (
              <>
                <Button variant="quiet" disabled={acts.busy} onClick={() => acts.set("later")}>
                  Move to later
                </Button>
                <Button variant="quiet" disabled={acts.busy} onClick={() => acts.set("dropped")}>
                  Drop this part
                </Button>
              </>
            ) : (
              <Button disabled={acts.busy} onClick={() => acts.set("on")}>
                Put back on the list
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
