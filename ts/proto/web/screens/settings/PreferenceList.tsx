import { useState } from "preact/hooks";
import {
  addPreference,
  editPreference,
  movePreference,
  type Preference,
  removePreference,
} from "../../api/preferences.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

interface RowProps {
  readonly item: Preference;
  // The project the other list holds for, or null where that is the list for all projects;
  // undefined where there is no other list to move to.
  readonly other: string | null | undefined;
  readonly onChanged: () => void;
}
function Row({ item, other, onChanged }: RowProps) {
  const action = useAction("The preference was not changed");
  const [draft, setDraft] = useState<string | null>(null);
  const run = (task: () => Promise<unknown>) =>
    void action.run(async () => {
      await task();
      setDraft(null);
      onChanged();
    });
  const refused = item.finding?.kind === "fixed";
  return (
    <li data-refused={refused || undefined}>
      {draft === null ? (
        <p>{item.text}</p>
      ) : (
        <textarea
          rows={2}
          value={draft}
          aria-label="Working preference"
          onInput={(event) => setDraft(event.currentTarget.value)}
        />
      )}
      {item.checking && <p class="meta">Checking…</p>}
      {item.finding && (
        <p class="preference-finding" data-kind={item.finding.kind}>
          {refused && <strong>Not followed. </strong>}
          {item.finding.text}
        </p>
      )}
      <span class="button-row">
        {draft === null ? (
          <>
            <Button variant="quiet" onClick={() => setDraft(item.text)}>
              Edit
            </Button>
            {other !== undefined && (
              <Button
                variant="quiet"
                disabled={action.pending}
                onClick={() => run(() => movePreference(item.id, other))}
              >
                {other === null ? "Move to all projects" : "Move to this project"}
              </Button>
            )}
            <Button
              variant="quiet"
              disabled={action.pending}
              onClick={() => run(() => removePreference(item.id))}
            >
              Remove
            </Button>
          </>
        ) : (
          <>
            <Button
              disabled={action.pending || draft.trim() === "" || draft.trim() === item.text}
              onClick={() => run(() => editPreference(item.id, draft.trim()))}
            >
              Save
            </Button>
            <Button variant="quiet" onClick={() => setDraft(null)}>
              Cancel
            </Button>
          </>
        )}
      </span>
      <Failure of={action} />
    </li>
  );
}

interface Props {
  readonly title: string;
  readonly items: readonly Preference[];
  // The project the list holds for, or null for all projects.
  readonly project: string | null;
  readonly other: string | null | undefined;
  readonly onChanged: () => void;
}
// One list of working preferences, with the field that adds a sentence to it.
export function PreferenceList({ title, items, project, other, onChanged }: Props) {
  const action = useAction("The preference was not added");
  const [text, setText] = useState("");
  const add = () => {
    if (text.trim() === "") return;
    void action.run(async () => {
      await addPreference(text.trim(), project);
      setText("");
      onChanged();
    });
  };
  return (
    <section class="preference-list">
      <h2 class="label">{title}</h2>
      {items.length === 0 && (
        <p class="meta">
          No preferences {project === null ? "for all projects" : "for this project"} yet. Write one
          below.
        </p>
      )}
      <ul>
        {items.map((item) => (
          <Row key={item.id} item={item} other={other} onChanged={onChanged} />
        ))}
      </ul>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <textarea
          rows={2}
          value={text}
          aria-label={`New preference, ${title.toLowerCase()}`}
          placeholder="Keep replies to two sentences."
          onInput={(event) => setText(event.currentTarget.value)}
        />
        <Button type="submit" disabled={action.pending || text.trim() === ""}>
          Add
        </Button>
      </form>
      <Failure of={action} />
    </section>
  );
}
