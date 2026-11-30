import { Search } from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { ProjectMark } from "../parts/mark/ProjectMark.tsx";
import { labelOf as projectLabel } from "../state/marks.ts";
import { ALL } from "../state/scope.ts";
import { NewProject } from "./NewProject.tsx";

export interface ProjectChoice {
  // A project's name, or the word for all projects.
  readonly value: string;
  readonly waiting: number;
  // What sets the choice apart: open now, or the one open before.
  readonly note: string | null;
}
interface Props {
  // In the order they are listed, all projects first.
  readonly choices: readonly ProjectChoice[];
  // The choice Enter opens before anything is typed or moved.
  readonly preselected: string;
  readonly onOpen: (value: string) => void;
  readonly onClose: () => void;
}
// Without a search, the list stops here and says how many more there are.
const SHOWN = 7;
const labelOf = (value: string) => (value === ALL ? "All projects" : projectLabel(value));
const waits = (count: number) => (count > 0 ? `${count} waiting` : "Nothing waiting");

// A dialogue over the page to open one project or all: a search field, the choices with how much
// waits in each, arrows to move, and Enter to open.
export function ProjectDialog({ choices, preselected, onOpen, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [wanted, setWanted] = useState("");
  const [picked, setPicked] = useState(preselected);
  useEffect(() => dialog.current?.showModal(), []);
  const query = wanted.trim().toLowerCase();
  const found = choices.filter((choice) => labelOf(choice.value).toLowerCase().includes(query));
  const shown = query ? found : found.slice(0, SHOWN);
  const at = Math.max(
    0,
    shown.findIndex((choice) => choice.value === picked),
  );
  const onKey = (event: KeyboardEvent) => {
    const by = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    const chosen = shown[at];
    if (by !== 0) setPicked(shown[(at + by + shown.length) % shown.length]?.value ?? picked);
    else if (event.key === "Enter" && chosen) onOpen(chosen.value);
    else return;
    event.preventDefault();
  };
  return (
    <dialog
      class="project-dialog"
      ref={dialog}
      aria-label="Open project"
      onClose={onClose}
      onKeyDown={onKey}
      // A click on the dimmed page around the dialogue closes it.
      onClick={(event) => event.target === dialog.current && onClose()}
    >
      <div class="project-dialog-body">
        <span class="label">Open project</span>
        <label class="project-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="text"
            placeholder="Type a name"
            aria-label="Project name"
            value={wanted}
            onInput={(event) => setWanted(event.currentTarget.value)}
          />
        </label>
        <ul>
          {shown.map((choice, index) => (
            <li key={choice.value}>
              <button
                type="button"
                class={`project-choice${index === at ? " picked" : ""}`}
                onClick={() => onOpen(choice.value)}
                onPointerMove={() => setPicked(choice.value)}
              >
                <ProjectMark project={choice.value === ALL ? null : choice.value} small />
                <span class="project-choice-name">
                  {labelOf(choice.value)}
                  {choice.note && <span class="meta"> · {choice.note}</span>}
                </span>
                <span class="meta">{waits(choice.waiting)}</span>
              </button>
            </li>
          ))}
        </ul>
        {shown.length === 0 && <p class="meta">No project of that name.</p>}
        {found.length > shown.length && (
          <p class="meta">{found.length - shown.length} more. Type to find them.</p>
        )}
        <NewProject labelled onMade={onClose} />
        <p class="project-keys meta">
          Choose <kbd>↑</kbd> <kbd>↓</kbd> · Open <kbd>Enter</kbd> · Close <kbd>Esc</kbd>
        </p>
      </div>
    </dialog>
  );
}
