import { useEffect, useRef } from "preact/hooks";
import { Redirect, useLocation } from "wouter-preact";
import { type LogEntry, readLog } from "../../api/log.ts";
import { listProjects } from "../../api/records.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Memory, useRemembered } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { stamp } from "../../parts/stamp.ts";
import { logPath } from "../../parts/taskPaths.ts";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { LogRow } from "./LogRow.tsx";
import { TimelineView } from "./TimelineView.tsx";

const ORDERS = [
  { id: "oldest", title: "Oldest first" },
  { id: "newest", title: "Newest first" },
] as const;
const BY = [
  { id: "all", title: "All" },
  { id: "person", title: "You" },
  { id: "session", title: "Session" },
] as const;
const VIEWS = [
  { id: "timeline", title: "Time line" },
  { id: "list", title: "List" },
] as const;
type View = (typeof VIEWS)[number]["id"];
type Order = (typeof ORDERS)[number]["id"];
type By = (typeof BY)[number]["id"];
const undoable = (entry: LogEntry): boolean =>
  entry.undo?.state === "open" || (entry.changes ?? []).some(undoable);

const DAY_MS = 86_400_000;
const dayOf = (at: string) => stamp(at).slice(0, 10);
// The entries under the day they were made on, in the order given.
function daysOf(entries: readonly LogEntry[]): readonly (readonly [string, LogEntry[]])[] {
  const days: [string, LogEntry[]][] = [];
  for (const entry of entries) {
    const day = dayOf(entry.at);
    const last = days.at(-1);
    if (last?.[0] === day) last[1].push(entry);
    else days.push([day, [entry]]);
  }
  return days;
}
// A day as its heading names it: "Today, 1 December", or the date alone for an earlier day.
function dayTitle(day: string): string {
  const date = new Date(`${day}T12:00`);
  const long = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const now = Date.now();
  if (day === dayOf(new Date(now).toISOString())) return `Today, ${long}`;
  if (day === dayOf(new Date(now - DAY_MS).toISOString())) return `Yesterday, ${long}`;
  return long;
}

interface ChoiceProps<T extends string> {
  readonly legend: string;
  readonly options: readonly { readonly id: T; readonly title: string }[];
  readonly chosen: T;
  readonly onChoose: (id: T) => void;
}
function Choice<T extends string>({ legend, options, chosen, onChoose }: ChoiceProps<T>) {
  return (
    <fieldset class="chips">
      <legend>{legend}</legend>
      {options.map((each) => (
        <button
          key={each.id}
          type="button"
          class={chosen === each.id ? "on" : undefined}
          aria-pressed={chosen === each.id}
          onClick={() => onChoose(each.id)}
        >
          {each.title}
        </button>
      ))}
    </fieldset>
  );
}

function Entries({ project }: { readonly project: string }) {
  const loaded = useLoad(() => readLog(project), [project], "The log did not load");
  const [order, setOrder] = useRemembered<Order>("log/order", "oldest");
  const [by, setBy] = useRemembered<By>("log/by", "all");
  const [open, setOpen] = useRemembered("log/undoable", false);
  const box = useRef<HTMLDivElement>(null);
  const shown = (loaded.data ?? []).filter(
    (entry) => (by === "all" || entry.by === by) && (!open || undoable(entry)),
  );
  // Oldest first reads like the chat, so it opens at its end.
  useEffect(() => {
    if (order === "oldest" && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [order, shown.length]);
  if (loaded.error) return <Failure of={loaded} page />;
  if (!loaded.data) return null;
  if (loaded.data.length === 0)
    return (
      <p class="empty">
        Changes to the roadmap, records, and answers to proposals are listed here once there are
        any.
      </p>
    );
  return (
    <>
      <div class="log-tools">
        <Choice legend="Order" options={ORDERS} chosen={order} onChoose={setOrder} />
        <Choice legend="Done by" options={BY} chosen={by} onChoose={setBy} />
        <fieldset class="chips">
          <legend>Show</legend>
          <button
            type="button"
            class={open ? "on" : undefined}
            aria-pressed={open}
            onClick={() => setOpen(!open)}
          >
            Can be undone
          </button>
        </fieldset>
      </div>
      <div class="project-log" ref={box}>
        {shown.length === 0 && (
          <div class="empty">
            <p>No entries match these filters.</p>
            <Button
              onClick={() => {
                setBy("all");
                setOpen(false);
              }}
            >
              Show all entries
            </Button>
          </div>
        )}
        {daysOf(order === "oldest" ? shown : shown.toReversed()).map(([day, entries]) => (
          <section key={day}>
            <h2 class="log-day">{dayTitle(day)}</h2>
            <ol>
              {entries.map((entry) => (
                <LogRow
                  key={entry.id}
                  project={project}
                  entry={entry}
                  reversed={order === "newest"}
                  onChanged={loaded.reload}
                />
              ))}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}

// The log on a line of time, or as the list to read.
function Views({ project }: { readonly project: string }) {
  const [view, setView] = useRemembered<View>("view", "timeline");
  return (
    <>
      <div class="log-tools">
        <Choice legend="Show" options={VIEWS} chosen={view} onChoose={setView} />
      </div>
      {view === "timeline" ? <TimelineView project={project} /> : <Entries project={project} />}
    </>
  );
}

// Everything done to a project, each entry with its undo.
export function LogScreen({ project }: { readonly project: string | undefined }) {
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
  const scope = useScope();
  const first = useLastProject("log", project) ?? projects.data?.[0];
  if (scope && project !== scope) return <Redirect to={logPath(scope)} />;
  if (project === undefined) return first ? <Redirect to={logPath(first)} /> : null;
  return (
    <section class="screen log-screen">
      <header class="screen-head">
        <h1>Log</h1>
      </header>
      {!scope && (
        <div class="board-tools">
          <ProjectChips
            projects={projects.data ?? []}
            current={project}
            onChoose={(each) => navigate(logPath(each))}
          />
        </div>
      )}
      <Memory key={project} at={`log/${project}`}>
        <Views project={project} />
      </Memory>
    </section>
  );
}
