import { useState } from "preact/hooks";
import type { Summary } from "../../api/records.ts";
import type { Section } from "../../api/sections.ts";
import { Button } from "../../parts/Button.tsx";
import { blocksOf } from "./sections.ts";

interface Props {
  // The area's entries that stand on their own; one that rests on another moves with it.
  readonly rows: readonly { readonly entry: Summary; readonly depth: number }[];
  readonly sections: readonly Section[];
  readonly saving: boolean;
  readonly onSave: (sections: readonly Section[]) => void;
  readonly onCancel: () => void;
}
// An area's sections as she changes them: each section's name, and for each entry the section it
// is read under. A section left without entries is dropped on saving.
export function SectionEditor({ rows, sections, saving, onSave, onCancel }: Props) {
  const [names, setNames] = useState(() => sections.map((section) => section.name));
  const [placed, setPlaced] = useState(
    () =>
      new Map(
        sections.flatMap((section, at) => section.entries.map((entry) => [entry, at] as const)),
      ),
  );
  const drawn = names.map((name, at) => ({
    name,
    entries: [...placed].filter(([, section]) => section === at).map(([entry]) => entry),
  }));
  const tops = rows.filter((row) => row.depth === 0);
  const named = names.every((name) => name.trim() !== "");
  return (
    <form
      class="section-editor"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(
          drawn
            .filter((section) => section.entries.length > 0)
            .map((section) => ({ ...section, name: section.name.trim() })),
        );
      }}
    >
      {blocksOf(tops, drawn).map((block) => {
        const at = block.name === null ? -1 : drawn.findIndex((each) => each.name === block.name);
        return (
          <fieldset key={at}>
            {at < 0 ? (
              <legend class="label">Not in a section</legend>
            ) : (
              <input
                aria-label="Section name"
                value={names[at]}
                onInput={(event) =>
                  setNames(names.map((name, i) => (i === at ? event.currentTarget.value : name)))
                }
              />
            )}
            <ul>
              {block.rows.map(({ entry }) => (
                <li key={entry.id}>
                  <span>{entry.title}</span>
                  <select
                    aria-label={`Section of ${entry.title}`}
                    value={String(placed.get(entry.id) ?? -1)}
                    onChange={(event) =>
                      setPlaced(new Map(placed).set(entry.id, Number(event.currentTarget.value)))
                    }
                  >
                    {at < 0 && <option value="-1">Not in a section</option>}
                    {names.map((name, i) => (
                      <option key={`${i}${name}`} value={String(i)}>
                        {name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </fieldset>
        );
      })}
      {!named && <p class="meta">Give every section a name.</p>}
      <div class="button-row">
        <Button type="submit" variant="primary" disabled={saving || !named}>
          Save sections
        </Button>
        <Button onClick={onCancel}>Keep sections as they are</Button>
      </div>
    </form>
  );
}
