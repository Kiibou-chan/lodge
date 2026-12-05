import { FileCode, SlidersHorizontal, SpellCheck, Tag, Workflow } from "lucide-preact";
import { Link } from "wouter-preact";
import { PREFERENCES_PATH, PreferenceIcon } from "../../parts/preferences.ts";
import { labelOf } from "../../state/marks.ts";
import { useScope } from "../../state/scope.ts";
import { CodeRulesScreen } from "../codeRules/CodeRulesScreen.tsx";
import { RulesScreen } from "../rules/RulesScreen.tsx";
import { BuildSettings } from "./BuildSettings.tsx";
import { FolderEditor } from "./FolderEditor.tsx";
import { MarkEditor } from "./MarkEditor.tsx";
import { NameEditor } from "./NameEditor.tsx";
import { PreferenceSettings } from "./PreferenceSettings.tsx";
import { SESSIONS_PATH, SessionSettings } from "./SessionSettings.tsx";

const TABS = [
  {
    id: "project",
    label: "Project",
    what: "The project's name, symbol, and folder",
    path: "/settings",
    icon: Tag,
  },
  {
    id: "preferences",
    label: "Working preferences",
    what: "How sessions work with you",
    path: PREFERENCES_PATH,
    icon: PreferenceIcon,
  },
  {
    id: "sessions",
    label: "Sessions and areas",
    what: "Models, effort, and which questions are yours",
    path: SESSIONS_PATH,
    icon: SlidersHorizontal,
  },
  {
    id: "rules",
    label: "Writing rules",
    what: "What agent text is checked against",
    path: "/settings/rules",
    icon: SpellCheck,
  },
  {
    id: "code",
    label: "Rules for code",
    what: "What builders keep to and judges read",
    path: "/settings/code",
    icon: FileCode,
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
        <>
          <NameEditor key={`${scope}/${labelOf(scope)}`} project={scope} />
          <MarkEditor project={scope} />
          <FolderEditor project={scope} />
        </>
      ) : (
        <>
          <p class="empty">
            The name, symbol, and folder of a project appear here. Open a project to set them.
          </p>
          <FolderEditor project={null} />
        </>
      )}
      <BuildSettings key={scope ?? ""} project={scope} />
      <p class="meta">Passkeys, agent tokens, and machines are not in this prototype.</p>
    </div>
  );
}
function WorkflowSettings() {
  return (
    <div class="settings-body">
      <p>Not in this prototype: a project's workflow for each kind of task, and changing it.</p>
    </div>
  );
}

interface Props {
  readonly tab: SettingsTab;
  // The writing rule a finding linked to.
  readonly rule?: string | undefined;
}
// What is set up once and opened rarely: the project's name and mark, the working preferences,
// the writing rules, and the workflow.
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
      {tab === "preferences" && <PreferenceSettings />}
      {tab === "sessions" && <SessionSettings />}
      {tab === "rules" && <RulesScreen marked={rule} />}
      {tab === "code" && <CodeRulesScreen />}
      {tab === "workflow" && <WorkflowSettings />}
    </section>
  );
}
