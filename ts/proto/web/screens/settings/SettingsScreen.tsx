import { SpellCheck, Tag, Workflow } from "lucide-preact";
import { Link } from "wouter-preact";
import { useScope } from "../../state/scope.ts";
import { RulesScreen } from "../rules/RulesScreen.tsx";
import { MarkEditor } from "./MarkEditor.tsx";

const TABS = [
  { id: "project", label: "Project", what: "Its mark", path: "/settings", icon: Tag },
  {
    id: "rules",
    label: "Writing rules",
    what: "What agent text is checked against",
    path: "/settings/rules",
    icon: SpellCheck,
  },
  {
    id: "workflow",
    label: "Workflow",
    what: "The steps a task goes through",
    path: "/settings/workflow",
    icon: Workflow,
  },
] as const;
type SettingsTab = (typeof TABS)[number]["id"];

function ProjectSettings() {
  const scope = useScope();
  return (
    <div class="settings-body">
      {scope ? (
        <MarkEditor project={scope} />
      ) : (
        <p class="empty">Open a project to set its mark.</p>
      )}
      <p class="meta">
        Passkeys, agent tokens, and machines, as the built page has them, are not in the prototype.
      </p>
    </div>
  );
}
function WorkflowSettings() {
  return (
    <div class="settings-body">
      <p>A project's workflow per task kind, and changing it.</p>
      <p class="meta">Step 6 of the prototype. Follows s-fns8m3.</p>
    </div>
  );
}

interface Props {
  readonly tab: SettingsTab;
  // The writing rule a finding linked to.
  readonly rule?: string | undefined;
}
// What is set up once and opened rarely: the project's mark, the writing rules, and the workflow.
export function SettingsScreen({ tab, rule }: Props) {
  return (
    <section class="screen settings">
      <nav class="settings-areas" aria-label="Settings">
        <h1>Settings</h1>
        <ul>
          {TABS.map((each) => (
            <li key={each.id}>
              <Link
                href={each.path}
                class={each.id === tab ? "active" : undefined}
                aria-current={each.id === tab ? "page" : undefined}
              >
                <each.icon size={16} aria-hidden="true" />
                <span>{each.label}</span>
                <span class="meta">{each.what}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {tab === "project" && <ProjectSettings />}
      {tab === "rules" && <RulesScreen marked={rule} />}
      {tab === "workflow" && <WorkflowSettings />}
    </section>
  );
}
