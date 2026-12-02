import { readOptions, setOption } from "../../api/options.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";

// What the person switches on or off about how sessions work, for all projects.
export function OptionSwitches() {
  const loaded = useLoad(readOptions, [], "The setting for the list did not load");
  const action = useAction("The setting for the list was not changed");
  if (loaded.error) return <Failure of={loaded} />;
  const options = loaded.data;
  if (!options) return null;
  return (
    <section class="option-switches">
      <h2 class="label">How sessions ask</h2>
      <label class="tick">
        <input
          type="checkbox"
          checked={options.askList}
          disabled={action.pending}
          onChange={(event) => {
            const on = event.currentTarget.checked;
            void action.run(async () => {
              await setOption("askList", on);
              loaded.reload();
            });
          }}
        />
        <span>
          Keep a list of points still to ask
          <span class="meta option-what">
            A session writes down what the project still needs settled and asks it a few points at a
            time. It proposes the roadmap once the list is empty. This holds for all projects, from
            a session's next turn.
          </span>
        </span>
      </label>
      <Failure of={action} />
    </section>
  );
}
