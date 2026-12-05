import { call } from "../../api/client.ts";
import { readSettings, type ScopeSettings, setSetting } from "../../api/settings.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { CommandPermissions } from "../build/CommandPermissions.tsx";

interface BuildSettingsData extends ScopeSettings {
  readonly buildPermissions?: readonly { kind: string; text: string }[];
}

export function BuildSettings({ project }: { readonly project: string | null }) {
  const place = { project };
  const loaded = useLoad((): Promise<BuildSettingsData> => readSettings(place), [project]);
  const action = useAction("Build settings did not change. Try again.");
  const change = (key: string, value: string) =>
    void action.run(() => setSetting(place, key, value || null).then(loaded.reload));
  const select = (
    key: string,
    label: string,
    hint: string,
    options: readonly (readonly [string, string])[],
  ) => {
    const saved = loaded.data?.values[key];
    const above = options.find(([value]) => value === saved?.above.value)?.[1];
    return (
      <label class="scope-switch">
        <span class="label">{label}</span>
        <select
          disabled={action.pending}
          value={saved?.own ?? ""}
          onChange={(event) => change(key, event.currentTarget.value)}
        >
          <option value="">
            {project === null ? "Use the default" : "Use the setting for all projects"}
            {above ? ` (${above})` : ""}
          </option>
          {options.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
        <span class="meta">{hint}</span>
      </label>
    );
  };
  return (
    <section class="mark-editor">
      <h2>Build commands</h2>
      <Failure of={loaded} />
      {loaded.data && (
        <>
          {select(
            "build.commands",
            "Command approval",
            "With asking on, a build waits until you answer.",
            [
              ["ask", "Ask me before a build runs a new command"],
              ["all", "Builds run every command without asking"],
            ],
          )}
          {select(
            "build.without",
            "Building without you",
            "Without you, the coordinator of a build answers the builders and accepts their steps itself, records each answer as its own decision for you to confirm later, and builds run every command without asking.",
            [
              ["off", "Ask me what the coordinator cannot answer"],
              ["on", "Build without me"],
            ],
          )}
          {select(
            "build.sandbox",
            "Build sandbox",
            "The sandbox stops build commands from changing files outside the project and from using the network.",
            [
              ["on", "Keep build commands inside the project folder"],
              ["off", "Let build commands reach the whole machine"],
            ],
          )}
          {project !== null && (
            <>
              <span class="label">Approved commands and repositories</span>
              {!loaded.data.buildPermissions?.length && (
                <p class="meta">
                  Commands and repositories appear here when you approve them for this project.
                </p>
              )}
              {loaded.data.buildPermissions?.map(({ kind, text }) => (
                <div key={JSON.stringify([kind, text])} class="name-editor">
                  <code>{text}</code>
                  <Button
                    disabled={action.pending}
                    onClick={() =>
                      void action.run(() =>
                        call("build-permission-revoke", { project, kind, text }).then(
                          loaded.reload,
                        ),
                      )
                    }
                  >
                    {kind === "repository" ? "Remove trust" : "Remove approval"}
                  </Button>
                </div>
              ))}
              <CommandPermissions project={project} onAnswered={loaded.reload} />
            </>
          )}
          <Failure of={action} />
        </>
      )}
    </section>
  );
}
