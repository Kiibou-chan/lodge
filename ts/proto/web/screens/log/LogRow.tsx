import { ChevronDown, ChevronRight, Undo2 } from "lucide-preact";
import { Link } from "wouter-preact";
import { type LogEntry, undoEntry } from "../../api/log.ts";
import { Age } from "../../parts/Age.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { taskPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";

const WHO = { person: "You", session: "Session" } as const;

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

// An entry's line; one about a record or a plan leads there.
function What({ project, entry }: Pick<Props, "project" | "entry">) {
  const href = entry.record
    ? recordPath(project, entry.record)
    : entry.task
      ? taskPath(project, entry.task)
      : null;
  return href ? <Link href={href}>{entry.text}</Link> : <span>{entry.text}</span>;
}

// One entry of a project's log. A session's turn unfolds to its single changes.
export function LogRow({ project, entry, onChanged, reversed }: Props) {
  const [open, setOpen] = useRemembered(`log/turn/${entry.id}`, false);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <li class="log-entry" data-undone={entry.undo?.state === "done" ? "" : undefined}>
      <div class="log-row" data-by={entry.by}>
        <Age at={entry.at} />
        <span class="meta">{WHO[entry.by]}</span>
        {entry.changes ? (
          <button
            type="button"
            class="log-turn"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Chevron size={14} aria-hidden="true" />
            {entry.text}
          </button>
        ) : (
          <What project={project} entry={entry} />
        )}
        <UndoCell project={project} entry={entry} onChanged={onChanged} />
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
