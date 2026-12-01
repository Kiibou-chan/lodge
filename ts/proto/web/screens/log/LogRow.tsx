import {
  ArrowRightLeft,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleSlash,
  Clock,
  ListChecks,
  ListPlus,
  type LucideIcon,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  Replace,
  Square,
  SquareCheck,
  Undo2,
  X,
} from "lucide-preact";
import { type LogAction, type LogEntry, type LogRef, undoEntry } from "../../api/log.ts";
import { Age } from "../../parts/Age.tsx";
import { checkedSummary, RoadmapChecks } from "../../parts/check/RoadmapChecks.tsx";
import { WordDiff } from "../../parts/check/WordDiff.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { stamp } from "../../parts/stamp.ts";
import { useAction } from "../../parts/useAction.ts";
import { LogChip } from "./LogChip.tsx";

const WHO = { person: "You", session: "Session" } as const;
const ICONS: Readonly<Record<Exclude<LogAction, "turn">, LucideIcon>> = {
  add: Plus,
  replace: Replace,
  change: Pencil,
  move: ArrowRightLeft,
  reorder: ArrowUpDown,
  postpone: Clock,
  drop: CircleSlash,
  restore: ListPlus,
  remove: Minus,
  accept: Check,
  decline: X,
  confirm: CircleCheck,
  thread: MessageCircle,
  tick: SquareCheck,
  stop: Square,
  undo: Undo2,
  check: ListChecks,
};

interface Props {
  readonly project: string;
  readonly entry: LogEntry;
  readonly onChanged: () => void;
  // Whether a turn's changes are listed newest first, as the log around it is.
  readonly reversed?: boolean;
}
// What can be done about an entry: undo it, or read why not, or when it was undone.
function UndoCell({ project, entry, onChanged }: Props) {
  const action = useAction("The entry was not undone");
  const { undo } = entry;
  if (!undo) return null;
  if (undo.state === "done")
    return (
      <span class="meta log-undo">
        Undone <Age at={undo.at} ago />
      </span>
    );
  if (undo.state === "refused")
    return <span class="meta log-undo">Cannot be undone. {undo.why}</span>;
  return (
    <span class="log-undo">
      <button
        type="button"
        class="btn btn-plain"
        disabled={action.pending}
        onClick={() =>
          void action.run(async () => {
            await undoEntry(project, entry.id);
            onChanged();
          })
        }
      >
        <Undo2 size={14} aria-hidden="true" />
        Undo
      </button>
      <Failure of={action} />
    </span>
  );
}

interface SideProps {
  readonly project: string;
  readonly label: string;
  readonly of: LogRef | string;
}
function Side({ project, label, of }: SideProps) {
  return (
    <>
      <span class="log-label">{label}</span>
      {typeof of === "string" ? <span>{of}</span> : <LogChip project={project} of={of} />}
    </>
  );
}
// What the thing was before and is now, under the entry's line.
function Detail({ project, entry }: Pick<Props, "project" | "entry">) {
  const { before, now, runs } = entry;
  if (runs)
    return runs.every((run) => run.outcome === "clean") ? null : (
      <div class="log-detail log-checks">
        <RoadmapChecks runs={runs} />
      </div>
    );
  if (before === undefined && now === undefined) return null;
  const sides = (
    <>
      {before !== undefined && <Side project={project} label="Before" of={before} />}
      {now !== undefined && <Side project={project} label="Now" of={now} />}
    </>
  );
  return (
    <div class="log-detail">
      {entry.reworded && typeof before === "string" && typeof now === "string" ? (
        <WordDiff before={before} after={now} rewritten={sides} />
      ) : (
        sides
      )}
    </div>
  );
}

// One entry of a project's log. A session's turn unfolds to its single changes.
export function LogRow({ project, entry, onChanged, reversed }: Props) {
  const [open, setOpen] = useRemembered(`log/turn/${entry.id}`, false);
  const Icon = entry.action === "turn" ? (open ? ChevronDown : ChevronRight) : ICONS[entry.action];
  const line = (
    <>
      <Icon class="log-icon" size={14} aria-hidden="true" />
      <span>{entry.verb}</span>
      {entry.about && <LogChip project={project} of={entry.about} />}
      {entry.tail && <span>{entry.tail}</span>}
      {entry.runs && <span class="meta">· {checkedSummary(entry.runs)}</span>}
    </>
  );
  return (
    <li class="log-entry" data-undone={entry.undo?.state === "done" ? "" : undefined}>
      <div class="log-row" data-by={entry.by}>
        <time class="meta" dateTime={entry.at} title={stamp(entry.at)}>
          {stamp(entry.at).slice(-5)}
        </time>
        <span class="meta">{WHO[entry.by]}</span>
        {entry.changes ? (
          <button
            type="button"
            class="log-line log-turn"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {line}
          </button>
        ) : (
          <span class="log-line">{line}</span>
        )}
        <UndoCell project={project} entry={entry} onChanged={onChanged} />
        <Detail project={project} entry={entry} />
      </div>
      {entry.changes && open && (
        <ol class="log-changes">
          {(reversed ? entry.changes.toReversed() : entry.changes).map((change) => (
            <LogRow key={change.id} project={project} entry={change} onChanged={onChanged} />
          ))}
        </ol>
      )}
    </li>
  );
}
