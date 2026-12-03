import { useState } from "preact/hooks";
import { LEVELS, type Level } from "../../../shared/planCalls.ts";
import { setWaits } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { WAIT_LABELS } from "./words.ts";

interface Props {
  readonly project: string;
  readonly part: string;
  readonly waits: readonly Level[];
  readonly onChanged: () => void;
}
// Where the session waits for the person in a part's planning, as she chooses it: at each place
// she ticks. Everywhere else the session decides, and notes what it decided.
export function WaitsPanel({ project, part, waits, onChanged }: Props) {
  const [chosen, setChosen] = useState(waits);
  const [every, setEvery] = useState(false);
  const action = useAction("Your choice was not saved");
  const toggle = (level: Level) =>
    setChosen(
      chosen.includes(level) ? chosen.filter((each) => each !== level) : [...chosen, level],
    );
  const save = () =>
    action.run(async () => {
      if (every) await setWaits(project, null, chosen);
      await setWaits(project, part, chosen);
      onChanged();
    });
  return (
    <form
      class="waits-panel"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <fieldset>
        <legend>The session waits for you at</legend>
        {LEVELS.map((level) => (
          <label key={level}>
            <input
              type="checkbox"
              checked={chosen.includes(level)}
              onChange={() => toggle(level)}
            />
            {WAIT_LABELS[level]}
          </label>
        ))}
      </fieldset>
      <p class="meta">
        Where it does not wait, the session decides for itself. Read its decisions later and
        overturn any of them.
      </p>
      <p class="meta">
        It always waits for you in three cases: a question only you can settle, a problem it cannot
        fix, and a change to something you accepted.
      </p>
      <p class="meta">A change applies from the next task on.</p>
      <label>
        <input type="checkbox" checked={every} onChange={() => setEvery(!every)} />
        Use this for every part of the project
      </label>
      <span class="button-row">
        <Button type="submit" variant="primary" disabled={action.pending}>
          Save
        </Button>
      </span>
      <Failure of={action} />
    </form>
  );
}
