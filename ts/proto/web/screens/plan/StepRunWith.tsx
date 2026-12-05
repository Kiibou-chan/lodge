import type { Step } from "../../../shared/plans.ts";
import { EFFORTS, effortKey, MODELS, modelKey, ranWords } from "../../../shared/sessions.ts";
import { readSettings, setSetting } from "../../api/settings.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { SettingSelect } from "../settings/SettingSelect.tsx";
import { effortName, modelName } from "../settings/sessionWords.ts";
import { SettingStacks } from "../settingstack/SettingStack.tsx";

const MODEL = modelKey("building");
const EFFORT = effortKey("building");

// The model and the effort a step is built with, which she can set for the step before it is
// built, with what the planner suggested and why.
export function StepRunWith({ project, step }: { readonly project: string; readonly step: Step }) {
  const place = { project, row: step.id };
  const loaded = useLoad(() => readSettings(place), [project, step.id, step.state]);
  const action = useAction("The model or the effort was not changed");
  const model = loaded.data?.values[MODEL];
  const effort = loaded.data?.values[EFFORT];
  if (!model || !effort) return <Failure of={loaded} />;
  const holds = {
    model: model.own ?? model.above.value ?? "sonnet",
    effort: effort.own ?? effort.above.value,
  };
  const set = (key: string, value: string | null) =>
    void action.run(async () => {
      await setSetting(place, key, value);
      loaded.reload();
    });
  const { suggests } = step;
  return (
    <Fold name="run-with" class="step-run-with">
      <summary class="meta">
        Built with {ranWords(holds)} · <span class="link">Change how it is built</span>
      </summary>
      {suggests && (
        <p class="meta">
          The planner suggests
          {suggests.model !== undefined && ` ${modelName(suggests.model)}`}
          {suggests.model !== undefined && suggests.effort !== undefined && " at"}
          {suggests.effort !== undefined && ` ${effortName(suggests.effort).toLowerCase()} effort`}:{" "}
          {suggests.why}
        </p>
      )}
      <div class="step-run-selects">
        <SettingSelect
          label="Model"
          value={model}
          choices={MODELS}
          name={modelName}
          disabled={action.pending}
          marked={false}
          onChange={(value) => set(MODEL, value)}
        />
        <SettingSelect
          label="Effort"
          value={effort}
          choices={EFFORTS}
          name={effortName}
          disabled={action.pending}
          marked={false}
          onChange={(value) => set(EFFORT, value)}
        />
      </div>
      <Failure of={action} />
      <SettingStacks place={place} seen={loaded.data} onChanged={loaded.reload} />
    </Fold>
  );
}
