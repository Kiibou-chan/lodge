import { ChevronsUpDown } from "lucide-preact";
import { useState } from "preact/hooks";
import { Link, useLocation } from "wouter-preact";
import { listProjects } from "../api/records.ts";
import { useLoad } from "../parts/useLoad.ts";
import { ALL, useScope } from "../state/scope.ts";
import { items } from "../state/waiting.ts";

// Narrows every place to one project, or widens them to all; each choice says how much waits there.
// At phone width the list folds behind the name of the current choice.
export function ProjectSwitch() {
  const scope = useScope();
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const projects = useLoad(listProjects, []).data ?? [];
  const waiting = (project: string) =>
    items.value.filter((item) => item.project === project).length;
  // The same place in the other scope; a record or task open in the old one is left behind.
  const place = location.split("/")[1] ?? "";
  const choices = [
    { value: ALL, label: "All projects", count: items.value.length, on: scope === null },
    ...projects.map((project) => ({
      value: project,
      label: project,
      count: waiting(project),
      on: scope === project,
    })),
  ];
  return (
    <div class={`project-switch${open ? " open" : ""}`}>
      <span class="label">Project</span>
      <button type="button" class="project-current" onClick={() => setOpen(!open)}>
        {scope ?? "All"}
        <ChevronsUpDown size={14} aria-hidden="true" />
      </button>
      <ul class="project-list">
        {choices.map((choice) => (
          <li key={choice.value}>
            <Link
              // "~" leaves the current scope: the address is taken from the root.
              href={`~/${choice.value}/${place}`}
              class={`scope-choice${choice.on ? " active" : ""}`}
              aria-current={choice.on ? "true" : undefined}
              onClick={() => setOpen(false)}
            >
              {choice.label}
              {choice.count > 0 && <span class="count">{choice.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
