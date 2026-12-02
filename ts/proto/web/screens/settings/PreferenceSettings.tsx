import { readPreferences } from "../../api/preferences.ts";
import { Failure } from "../../parts/Failure.tsx";
import { usePolled } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { OptionSwitches } from "./OptionSwitches.tsx";
import { PreferenceList } from "./PreferenceList.tsx";

const POLL_MS = 2000;

// The person's working preferences: sentences on how sessions work with her, for all projects
// and, inside a project, for that one.
export function PreferenceSettings() {
  const scope = useScope();
  const loaded = usePolled(
    () => readPreferences(scope),
    [scope],
    POLL_MS,
    true,
    "The preferences did not load",
  );
  if (loaded.error) return <Failure of={loaded} page />;
  const read = loaded.data;
  if (!read) return null;
  return (
    <div class="settings-body">
      <p>
        Preferences say, in your own words, how sessions work with you. Sessions follow them from
        their next turn. Where two disagree, the one for the project applies there.
      </p>
      <p class="meta">
        A preference changes how a session asks, recommends, and replies. A record of yours still
        needs your words, and nothing happens without your yes.
      </p>
      {!read.live && (
        <p class="meta">This prototype runs without a real session, so nothing reads these.</p>
      )}
      {scope !== null && (
        <PreferenceList
          title="For this project"
          items={read.project}
          project={scope}
          other={null}
          onChanged={loaded.reload}
        />
      )}
      <PreferenceList
        title="For all projects"
        items={read.all}
        project={null}
        other={scope ?? undefined}
        onChanged={loaded.reload}
      />
      <OptionSwitches />
    </div>
  );
}
