import { type Options, readOptions, setOption } from "../../api/options.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";

interface Switch {
  readonly name: keyof Options;
  readonly heading: string;
  readonly label: string;
  readonly help: string;
}
const SWITCHES: readonly Switch[] = [
  {
    name: "askList",
    heading: "How sessions ask",
    label: "Keep a list of points still to ask",
    help: "A session writes down what the project still needs settled and asks it a few points at a time. It proposes the roadmap once the list is empty. This holds for all projects, from a session's next turn.",
  },
  {
    name: "debug",
    heading: "Debugging",
    label: "Show the debug view in chats",
    help: "A chat shows what each model did between the chat's own entries: what the session was given, a summary of its thinking, each tool call with its answer, and each automatic check with its reply. Everything is kept on this computer whether or not this setting is on.",
  },
];

interface Props extends Switch {
  readonly on: boolean;
  readonly onChanged: () => void;
}
function OptionSwitch({ name, heading, label, help, on, onChanged }: Props) {
  const action = useAction(`“${label}” was not changed`);
  return (
    <section class="option-switches">
      <h2 class="label">{heading}</h2>
      <label class="tick">
        <input
          type="checkbox"
          checked={on}
          disabled={action.pending}
          onChange={(event) => {
            const next = event.currentTarget.checked;
            void action.run(async () => {
              await setOption(name, next);
              onChanged();
            });
          }}
        />
        <span>
          {label}
          <span class="meta option-what">{help}</span>
        </span>
      </label>
      <Failure of={action} />
    </section>
  );
}

// What the person switches on or off about how sessions work, for all projects.
export function OptionSwitches() {
  const loaded = useLoad(readOptions, [], "These settings did not load");
  if (loaded.error) return <Failure of={loaded} />;
  const options = loaded.data;
  if (!options) return null;
  return (
    <>
      {SWITCHES.map((each) => (
        <OptionSwitch key={each.name} {...each} on={options[each.name]} onChanged={loaded.reload} />
      ))}
    </>
  );
}
