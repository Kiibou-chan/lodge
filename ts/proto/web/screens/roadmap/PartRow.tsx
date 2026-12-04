import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  GripVertical,
} from "lucide-preact";
import { useState } from "preact/hooks";
import { Link } from "wouter-preact";
import type { Plan, Planning } from "../../../shared/plans.ts";
import type { PartStanding } from "../../api/chat.ts";
import type { TaskGroup } from "../../api/tasks.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { sentence } from "../../parts/sentence.ts";
import { planningPath, planPagePath } from "../../parts/taskPaths.ts";
import { PlanCard } from "../board/PlanCard.tsx";
import { stepOf, type Views } from "../board/steps.ts";
import type { Part } from "../chat/parts.ts";
import type { Held, Point } from "../chat/view.ts";
import { PlanBoard } from "../plan/PlanBoard.tsx";
import { planWords } from "../plan/words.ts";
import { ContractLines } from "../run/ContractLines.tsx";
import { HoldChips, NeedsLine } from "../run/Needs.tsx";
import { type PartFields, PartForm } from "./PartForm.tsx";
import { PartHolds, type Placing } from "./PartHolds.tsx";
import type { DragOrder } from "./useDragOrder.ts";

// What the person can do to a part from its row.
interface PartActs {
  readonly plan: () => void;
  readonly set: (state: PartStanding) => void;
  readonly edit: (fields: PartFields) => void;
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
  readonly records: readonly Held[];
  // Its open points that are not settled.
  readonly points: readonly Point[];
  // Its plan with the plan's tasks, once one was created and read.
  readonly group: TaskGroup | undefined;
  // Its plan as the session worked it out, with every plan of the project beside it.
  readonly plan: Plan | undefined;
  readonly planning: Planning;
  readonly onChanged: () => void;
  readonly views: Views;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly drag: DragOrder | null;
  readonly acts: PartActs;
  readonly placing: Placing;
}

// How far a part is: waiting for the go, without a plan, or at its plan's step. Nothing for a
// part without a plan that is not on the list, since its group says where it stands.
function standingOf({
  part,
  group,
  views,
  plan,
  planning,
}: Pick<Props, "part" | "group" | "views" | "plan" | "planning">) {
  if (part.state === "proposed") return { text: "Proposed", done: false, tone: "start" };
  if (plan) return { tone: undefined, ...planWords(planning, plan), done: plan.state === "built" };
  if (!group)
    return part.state === "on" ? { text: "Not planned", done: true, tone: undefined } : null;
  const step = stepOf(group.task, views);
  return { text: sentence(step), done: group.task.state === "done", tone: undefined };
}

// One part of the roadmap as a row: its place, its name, how far it is, and how much the chat
// settled and left open for it. Unfolded, it shows its plan, those records, and those points.
export function PartRow(props: Props) {
  const { project, part, number, records, points, group, views, open, onToggle, drag, acts } =
    props;
  const { placing, plan } = props;
  const [editing, setEditing] = useState(false);
  const standing = standingOf(props);
  const Chevron = open ? ChevronDown : ChevronRight;
  const listed = part.state === "on" || part.state === "proposed";
  const bare = records.length + points.length === 0;
  // A check's findings belong to the proposal, and go with the person's answer to it.
  const checked = part.state === "proposed" ? part.notes : [];
  const contract = props.planning.contracts.get(part.id);
  const lines = contract?.lines.length ?? 0;
  // A part with as many open points as contract lines is mostly open.
  const mostlyOpen = points.length >= 2 && points.length >= lines;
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
            records.length > 0 && count(records.length, "entry", "entries"),
            points.length > 0 && count(points.length, "open point"),
            bare && "No entries or open points",
            checked.length > 0 && count(checked.length, "finding"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {listed && lines > 0 && contract?.state !== "accepted" && (
          <span class="step-chip" data-done="">
            Contract not accepted yet
          </span>
        )}
        {listed && plan?.state !== "built" && <HoldChips planning={props.planning} of={part.id} />}
        {standing && (
          <span
            class="step-chip"
            data-done={standing.done ? "" : undefined}
            data-tone={standing.tone}
          >
            {standing.text}
          </span>
        )}
        {plan && (
          <Link class="btn part-open" href={planPagePath(project, part.id)}>
            Open plan
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      {open && (
        <div class="part-body">
          {editing ? (
            <PartForm
              initial={part}
              submit="Save the changes"
              busy={acts.busy}
              onSubmit={acts.edit}
              onClose={() => setEditing(false)}
            />
          ) : (
            part.text !== "" && <p>{part.text}</p>
          )}
          <NeedsLine planning={props.planning} needs={props.planning.needs(part.id)} />
          {plan && (
            <p class="meta">
              Planned in its own chat.{" "}
              <Link href={planningPath(project, part.id)}>Open planning</Link>
            </p>
          )}
          {contract && lines > 0 && (
            <Fold name={`contract/${part.id}`} class="contract-fold">
              <summary>Contract, {count(lines, "line")}</summary>
              <ContractLines contract={contract} parts={props.planning.names} />
            </Fold>
          )}
          {mostlyOpen && !plan && (
            <p class="meta" data-tone="question">
              Much of this part is still open. The session asks about it when you plan the part.
            </p>
          )}
          <PartNotes notes={checked} />
          {bare && listed && (
            <p class="meta">
              Records and open points appear here once the chat adds them for this part.
            </p>
          )}
          {plan ? (
            <PlanBoard
              project={project}
              planning={props.planning}
              plan={plan}
              onChanged={props.onChanged}
              bare
            />
          ) : group ? (
            <PlanCard project={project} group={group} views={views} title="Plan" />
          ) : (
            part.state === "on" &&
            !editing && (
              <p class="part-plan">
                <Button variant="primary" disabled={acts.busy} onClick={acts.plan}>
                  Plan this part
                </Button>
                <span class="meta">
                  A session of its own plans this part in a chat of its own. It shows the part's
                  contract and asks you the open points there. Nothing is built until you accept the
                  plan.
                </span>
              </p>
            )
          )}
          <PartHolds
            project={project}
            records={records}
            points={points}
            part={part.id}
            placing={placing}
          />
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
            {!editing && (
              <Button variant="quiet" disabled={acts.busy} onClick={() => setEditing(true)}>
                Edit this part
              </Button>
            )}
            {!listed && (
              <Button disabled={acts.busy} onClick={() => acts.set("on")}>
                Put back on the list
              </Button>
            )}
            {part.state !== "later" && (
              <Button variant="quiet" disabled={acts.busy} onClick={() => acts.set("later")}>
                Move to later
              </Button>
            )}
            {part.state !== "dropped" && (
              <Button variant="quiet" disabled={acts.busy} onClick={() => acts.set("dropped")}>
                Drop this part
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}
