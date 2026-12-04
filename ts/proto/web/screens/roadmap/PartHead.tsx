import { ArrowRight, ChevronDown, ChevronRight, GripVertical } from "lucide-preact";
import { Link } from "wouter-preact";
import type { Plan, Planning } from "../../../shared/plans.ts";
import type { TaskGroup } from "../../api/tasks.ts";
import { count } from "../../parts/count.ts";
import { sentence } from "../../parts/sentence.ts";
import { planPagePath } from "../../parts/taskPaths.ts";
import { stepOf, type Views } from "../board/steps.ts";
import type { Part } from "../chat/parts.ts";
import { planWords } from "../plan/words.ts";
import { HoldChips } from "../run/Needs.tsx";
import type { DragOrder } from "./useDragOrder.ts";

interface Props {
  readonly project: string;
  readonly part: Part;
  // Its place on the list; null for a part that is not on it.
  readonly number: number | null;
  // How many records, unsettled open points, and findings of a check it holds.
  readonly holds: { readonly records: number; readonly points: number; readonly checked: number };
  readonly group: TaskGroup | undefined;
  readonly plan: Plan | undefined;
  readonly planning: Planning;
  readonly views: Views;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly drag: DragOrder | null;
  // Starts the part's planning; absent where the part cannot be planned from its row.
  readonly onPlan: (() => void) | undefined;
  readonly busy: boolean;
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

const CONTROLS = "a, button, select, .part-grip";

// The head of a part's row: its place, its name, what it is, how far it is, and the one thing to
// do next. A click anywhere on it but on a control unfolds the row.
export function PartHead(props: Props) {
  const { project, part, number, holds, plan, open, onToggle, drag } = props;
  const standing = standingOf(props);
  const Chevron = open ? ChevronDown : ChevronRight;
  const listed = part.state === "on" || part.state === "proposed";
  const contract = props.planning.contracts.get(part.id);
  const lines = contract?.lines.length ?? 0;
  const chip = standing && {
    class: "step-chip",
    "data-done": standing.done ? "" : undefined,
    "data-tone": standing.tone,
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the name inside is the button for the keyboard
    // biome-ignore lint/a11y/noStaticElementInteractions: the click only widens that button's target
    <div
      class="part-head"
      onClick={(event) => {
        if (!(event.target as Element).closest(CONTROLS)) onToggle();
      }}
    >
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
      {!open && part.text !== "" && <span class="meta part-text">{part.text}</span>}
      {part.mock && (
        <span class="tag" title="Its plan starts with a mock of the screen.">
          Needs a mock
        </span>
      )}
      <span class="meta part-counts">
        {[
          holds.records > 0 && count(holds.records, "entry", "entries"),
          holds.points > 0 && count(holds.points, "open point"),
          holds.records + holds.points === 0 && "No entries or open points",
          holds.checked > 0 && count(holds.checked, "finding"),
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {listed && plan && lines > 0 && contract?.state !== "accepted" && (
        <span class="step-chip" data-done="" title="You accept the contract on the plan's page.">
          Contract not accepted yet
        </span>
      )}
      {listed && plan?.state !== "built" && <HoldChips planning={props.planning} of={part.id} />}
      {chip &&
        (plan ? (
          <Link {...chip} href={planPagePath(project, part.id)}>
            {standing.text}
          </Link>
        ) : (
          <span {...chip}>{standing.text}</span>
        ))}
      {plan ? (
        <Link class="btn part-go part-open" href={planPagePath(project, part.id)}>
          Open plan
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      ) : (
        props.onPlan && (
          <button type="button" class="btn part-go" disabled={props.busy} onClick={props.onPlan}>
            Plan this part
          </button>
        )
      )}
    </div>
  );
}
