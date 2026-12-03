import { navigate } from "wouter-preact/use-browser-location";
import { listProjects } from "../../api/records.ts";
import { addArea, readSettings, setSetting } from "../../api/settings.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { labelOf } from "../../state/marks.ts";
import { ALL, baseOf, useScope } from "../../state/scope.ts";
import { SettingStacks } from "../settingstack/SettingStack.tsx";
import { AreaList } from "./AreaList.tsx";
import { SessionKinds } from "./SessionKinds.tsx";

export const SESSIONS_PATH = "/settings/sessions";

// Where another piece of the prototype puts the rules for code.
function RulesForCodeMount() {
  return (
    <section class="settings-mount" data-mount="rules-for-code">
      <h2>Rules for code</h2>
      <p class="meta">Not in this prototype yet.</p>
    </section>
  );
}
// Where another piece of the prototype puts the checks of a build.
function ChecksMount() {
  return (
    <section class="settings-mount" data-mount="checks">
      <h2>Checks</h2>
      <p class="meta">Not in this prototype yet.</p>
    </section>
  );
}

// Which scope the settings below are for: all projects, or one project.
function ScopeSwitch({ scope }: { readonly scope: string | null }) {
  const projects = useLoad(listProjects, []).data ?? [];
  return (
    <label class="scope-switch">
      <span class="label">Settings for</span>
      <select
        value={scope ?? ALL}
        onChange={(event) => {
          const value = event.currentTarget.value;
          navigate(`${baseOf(value === ALL ? null : value)}${SESSIONS_PATH}`);
        }}
      >
        <option value={ALL}>All projects</option>
        {projects.map((project) => (
          <option key={project} value={project}>
            {labelOf(project)}
          </option>
        ))}
      </select>
    </label>
  );
}

// How sessions run and which detail questions are yours, for all projects or for one.
export function SessionSettings() {
  const scope = useScope();
  const place = { project: scope };
  const loaded = useLoad(() => readSettings(place), [scope], "These settings did not load");
  const action = useAction("The setting was not changed");
  const set = (key: string, value: string | null) =>
    void action.run(async () => {
      await setSetting(place, key, value);
      loaded.reload();
    });
  const add = (name: string, what: string) =>
    action.run(async () => {
      await addArea(scope, name, what);
      loaded.reload();
    });
  return (
    <div class="settings-body session-settings">
      <ScopeSwitch scope={scope} />
      <p class="meta">
        {scope === null
          ? "What is set here holds in every project that does not set its own."
          : "What is not set here comes from the settings for all projects."}
      </p>
      <Failure of={loaded} />
      <Failure of={action} />
      {loaded.data && (
        <>
          <SessionKinds read={loaded.data} project={scope} pending={action.pending} set={set} />
          <section class="session-stacks">
            <h2>Where each setting comes from</h2>
            <p class="meta">
              Each level from here up to the prototype's default; the first that sets a value holds.
              Press a level to set or clear it there.
            </p>
            <SettingStacks place={place} seen={loaded.data} onChanged={loaded.reload} />
          </section>
          <AreaList
            read={loaded.data}
            project={scope}
            pending={action.pending}
            set={set}
            add={add}
          />
        </>
      )}
      <RulesForCodeMount />
      <ChecksMount />
    </div>
  );
}
