import { useEffect, useState } from "preact/hooks";
import { useLocation } from "wouter-preact";
import { navigate } from "wouter-preact/use-browser-location";
import { listProjects } from "../api/records.ts";
import { ProjectMark } from "../parts/mark/ProjectMark.tsx";
import { useLoad } from "../parts/useLoad.ts";
import { labelOf } from "../state/marks.ts";
import { lastPlaceIn } from "../state/places.ts";
import { noteOpened, recentScopes } from "../state/recent.ts";
import { ALL, baseOf, useScope } from "../state/scope.ts";
import { items } from "../state/waiting.ts";
import { NewProject } from "./NewProject.tsx";
import { type ProjectChoice, ProjectDialog } from "./ProjectDialog.tsx";

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && ["TEXTAREA", "INPUT", "SELECT"].includes(target.tagName);

// The rail's heading: it names the project every place is narrowed to, or says that
// all show, and opens the dialogue that changes it. P opens the dialogue too.
export function ProjectSwitch() {
  const scope = useScope();
  const current = scope ?? ALL;
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  // Read again whenever the dialogue opens, since a project may have been made since.
  const projects = useLoad(listProjects, [open]).data ?? [];
  useEffect(() => noteOpened(scope), [scope]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "p" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (typing(event.target)) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const choices = (): readonly ProjectChoice[] => {
    const recent = recentScopes();
    const before = recent.find((each) => each !== current && each !== ALL);
    // Projects by when they were last open, the never opened ones after them by name.
    const rank = (project: string) => {
      const at = recent.indexOf(project);
      return at === -1 ? recent.length : at;
    };
    const ordered = [...projects].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    const waiting = (project: string) =>
      items.value.filter((item) => item.project === project).length;
    const note = (value: string) =>
      value === current ? "Open now" : value === before ? "Last open" : null;
    return [
      { value: ALL, waiting: items.value.length, note: note(ALL) },
      ...ordered.map((value) => ({ value, waiting: waiting(value), note: note(value) })),
    ];
  };
  const listed = open ? choices() : [];
  // The project open before this one, so that P and Enter go back and forth between two.
  const preselected =
    listed.find((choice) => choice.note === "Last open") ??
    listed.find((choice) => choice.value !== current);
  // A scope opens where she left it; one she has not been in opens at the same place as this one.
  const place = location.split("/")[1] ?? "";
  return (
    <div class="project-switch">
      <button
        type="button"
        class="project-current"
        title="Open project (P)"
        onClick={() => setOpen(true)}
      >
        <ProjectMark project={scope} />
        <span class="project-name">{scope ? labelOf(scope) : "All projects"}</span>
      </button>
      <NewProject />
      {open && (
        <ProjectDialog
          choices={listed}
          preselected={preselected?.value ?? current}
          onClose={() => setOpen(false)}
          onOpen={(value) => {
            setOpen(false);
            navigate(lastPlaceIn(value) ?? `${baseOf(value === ALL ? null : value)}/${place}`);
          }}
        />
      )}
    </div>
  );
}
