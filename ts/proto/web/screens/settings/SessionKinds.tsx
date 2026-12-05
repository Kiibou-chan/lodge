import {
  EFFORTS,
  effortKey,
  MODELS,
  modelKey,
  SESSION_KINDS,
  SUGGESTION_USES,
  SUGGESTIONS_KEY,
} from "../../../shared/sessions.ts";
import type { ScopeSettings } from "../../api/settings.ts";
import { SettingSelect } from "./SettingSelect.tsx";
import { effortName, KIND_WORDS, modelName, USE_WORDS } from "./sessionWords.ts";

interface Props {
  readonly read: ScopeSettings;
  readonly project: string | null;
  readonly pending: boolean;
  readonly set: (key: string, value: string | null) => void;
}
const useName = (value: string | null) =>
  value === null ? "Default" : (USE_WORDS[value as keyof typeof USE_WORDS] ?? value);

// The section "Sessions": for each kind of session the provider, the model, and the effort, and
// what becomes of a model and an effort the planner suggests for a step.
export function SessionKinds({ read, project, pending, set }: Props) {
  const marked = project !== null;
  const suggestions = read.values[SUGGESTIONS_KEY];
  return (
    <section class="session-kinds">
      <h2>Sessions</h2>
      <p class="meta">
        Each kind of session runs with the model and the effort set here. A plan or a step can set
        its own on the plan's page; what is not set there comes from here.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Session</th>
            <th scope="col">Provider</th>
            <th scope="col">Model</th>
            <th scope="col">Effort</th>
          </tr>
        </thead>
        <tbody>
          {SESSION_KINDS.map((kind) => {
            const model = read.values[modelKey(kind)];
            const effort = read.values[effortKey(kind)];
            return (
              <tr key={kind}>
                <th scope="row">
                  {KIND_WORDS[kind].name}
                  <span class="meta option-what">{KIND_WORDS[kind].what}</span>
                </th>
                <td>Claude</td>
                <td>
                  {model && (
                    <SettingSelect
                      label={`Model for ${KIND_WORDS[kind].name.toLowerCase()}`}
                      value={model}
                      choices={MODELS}
                      name={modelName}
                      disabled={pending}
                      marked={marked}
                      onChange={(value) => set(modelKey(kind), value)}
                    />
                  )}
                </td>
                <td>
                  {effort && (
                    <SettingSelect
                      label={`Effort for ${KIND_WORDS[kind].name.toLowerCase()}`}
                      value={effort}
                      choices={EFFORTS}
                      name={effortName}
                      disabled={pending}
                      marked={marked}
                      onChange={(value) => set(effortKey(kind), value)}
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {suggestions && (
        <div class="session-suggestions">
          <SettingSelect
            label="A model and an effort the planner suggests for a step"
            value={suggestions}
            choices={SUGGESTION_USES}
            name={useName}
            disabled={pending}
            marked={marked}
            onChange={(value) => set(SUGGESTIONS_KEY, value)}
          />
          <p class="meta">
            A step's own setting always comes first. A suggestion that is used holds once you
            approve the plan, before what the plan, the project, or all projects set.
          </p>
        </div>
      )}
    </section>
  );
}
