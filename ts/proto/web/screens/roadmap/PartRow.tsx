import { useState } from "preact/hooks";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { FEATURES } from "../../../shared/roadmapCalls.ts";
import type { PartStanding } from "../../api/chat.ts";
import type { TaskGroup } from "../../api/tasks.ts";
import { count } from "../../parts/count.ts";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { PlanCard } from "../board/PlanCard.tsx";
import type { Views } from "../board/steps.ts";
import type { Part } from "../chat/parts.ts";
import type { Held, Point } from "../chat/view.ts";
import { PlanBoard } from "../plan/PlanBoard.tsx";
import { ContractLines } from "../run/ContractLines.tsx";
import { NeedsLine } from "../run/Needs.tsx";
import { AgainForm } from "./AgainForm.tsx";
import { PartActs } from "./PartActs.tsx";
import { type PartFields, PartForm } from "./PartForm.tsx";
import { PartHead } from "./PartHead.tsx";
import { PartHolds, type Placing } from "./PartHolds.tsx";
import type { DragOrder } from "./useDragOrder.ts";

// What the person can do to a part from its row.
interface Acts {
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
  readonly acts: Acts;
  readonly placing: Placing;
}

// How many contract lines a row shows of a part that has a plan with a page of its own.
const SHOWN_LINES = 3;

// One part of the roadmap as a row: its place, its name, how far it is, and how much the chat
// settled and left open for it. Unfolded, it shows its plan, those records, and those points.
export function PartRow(props: Props) {
  const { project, part, number, records, points, group, views, open, onToggle, drag, acts } =
    props;
  const { placing, plan } = props;
  const [editing, setEditing] = useState(false);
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
      <PartHead
        project={project}
        part={part}
        number={number}
        holds={{ records: records.length, points: points.length, checked: checked.length }}
        group={group}
        plan={plan}
        planning={props.planning}
        views={views}
        open={open}
        onToggle={onToggle}
        drag={drag}
        onPlan={part.state === "on" && !plan && !group ? acts.plan : undefined}
        busy={acts.busy}
      />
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
          {contract && lines > 0 && (
            <section class="part-contract">
              <h3 class="meta">
                Contract{contract.state === "accepted" ? "" : ", not accepted yet"} ·{" "}
                {count(lines, "line")}
              </h3>
              <ContractLines
                contract={contract}
                parts={props.planning.names}
                limit={plan ? SHOWN_LINES : undefined}
                stage={part.roadmap !== FEATURES}
              />
            </section>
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
            part.state === "on" && (
              <p class="meta">
                A session of its own plans this part in a chat of its own. It shows the part's
                contract and asks you the open points there. Nothing is built until you accept the
                plan.
              </p>
            )
          )}
          {plan?.state === "built" && part.state === "on" && (
            <AgainForm
              project={project}
              part={part.id}
              round={plan.round + 1}
              noun={part.roadmap === FEATURES ? "part" : "stage"}
              onChanged={props.onChanged}
            />
          )}
          <PartHolds
            project={project}
            records={records}
            points={points}
            part={part.id}
            placing={placing}
          />
          <PartActs
            part={part}
            busy={acts.busy}
            up={acts.up}
            down={acts.down}
            onEdit={editing ? undefined : () => setEditing(true)}
            onSet={acts.set}
          />
        </div>
      )}
    </li>
  );
}
