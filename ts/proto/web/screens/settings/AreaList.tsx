import { useState } from "preact/hooks";
import { areaKey } from "../../../shared/areas.ts";
import type { ScopeSettings } from "../../api/settings.ts";
import { SettingSelect } from "./SettingSelect.tsx";
import { OWNER_WORDS } from "./sessionWords.ts";

interface Props {
  readonly read: ScopeSettings;
  readonly project: string | null;
  readonly pending: boolean;
  readonly set: (key: string, value: string | null) => void;
  readonly add: (name: string, what: string) => Promise<void>;
}
const ownerName = (value: string | null) =>
  value === null ? "Default" : (OWNER_WORDS[value as keyof typeof OWNER_WORDS] ?? value);

// The section "Your areas": the areas of the detail questions a plan has, with who decides each
// one's questions, and a form for an area of her own.
export function AreaList({ read, project, pending, set, add }: Props) {
  const [name, setName] = useState("");
  const [what, setWhat] = useState("");
  return (
    <section class="area-list">
      <h2>Your areas</h2>
      <p class="meta">
        Before a plan's contract, its session lists the questions of how it is built. The questions
        of your areas are asked of you; the session decides the others and says what it dropped. You
        can move any question before you confirm the list.
      </p>
      <ul>
        {read.areas.map((area) => (
          <li key={area.id}>
            <div>
              <strong>{area.name}</strong>
              {area.what && <span class="meta option-what">{area.what}</span>}
            </div>
            <SettingSelect
              label={`Who decides questions on ${area.name.toLowerCase()}`}
              value={area}
              choices={["author", "session"]}
              name={ownerName}
              disabled={pending}
              marked={project !== null}
              onChange={(value) => set(areaKey(area.id), value)}
            />
          </li>
        ))}
      </ul>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void add(name, what).then(() => {
            setName("");
            setWhat("");
          });
        }}
      >
        <label>
          <span class="label">Another area</span>
          <input value={name} onInput={(event) => setName(event.currentTarget.value)} />
        </label>
        <label>
          <span class="label">Which questions it holds</span>
          <input value={what} onInput={(event) => setWhat(event.currentTarget.value)} />
        </label>
        <button type="submit" disabled={pending || name.trim() === ""}>
          Add area
        </button>
      </form>
      <p class="meta">
        {project === null
          ? "An area added here is in every project."
          : "An area added here is in this project only."}
      </p>
    </section>
  );
}
