import { useState } from "preact/hooks";
import {
  dropSections,
  proposeSections,
  readSections,
  type Section,
  setSections,
} from "../../api/sections.ts";
import { count } from "../../parts/count.ts";
import { recordPath } from "../../parts/RecordLink.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { AreaEntry } from "./AreaEntry.tsx";
import { GroupPage } from "./GroupPage.tsx";
import { factsOf, type Group } from "./groups.ts";
import type { Placings } from "./placing.ts";
import { SectionEditor } from "./SectionEditor.tsx";
import { SectionTools } from "./SectionTools.tsx";
import { blocksOf } from "./sections.ts";

interface Props {
  readonly project: string;
  readonly group: Group;
  // The entry that is unfolded.
  readonly openId: string | null;
  readonly placings: Placings;
  // Whether each entry names the parts it belongs to, which a part's own page leaves out.
  readonly withParts: boolean;
  readonly onChanged: () => void;
}
const anchor = (at: number) => `section-${at}`;

// One area of the specification as a page to read: its entries together, each with its whole
// statement and indented under the one it rests on, and under the area's sections where it has
// them. An entry unfolds in place.
export function AreaPage({ project, group, openId, placings, withParts, onChanged }: Props) {
  const names = new Map(placings.parts.map((part) => [part.id, part.name]));
  const { area } = group;
  const kept = useLoad(() => readSections(project), [project]);
  const sectioned = area === undefined ? undefined : kept.data?.[area];
  const action = useAction("The sections stay as they were");
  const [changing, setChanging] = useState(false);
  // A write to the area's sections, after which the page reads them again.
  const write = (task: (area: string) => Promise<unknown>) =>
    void action.run(async () => {
      if (area === undefined) return;
      await task(area);
      setChanging(false);
      kept.reload();
    });
  const save = (sections: readonly Section[]) => write((at) => setSections(project, at, sections));
  const entry = ({ entry: each, depth }: Group["rows"][number]) => {
    const placing = placings.of.get(each.id);
    return (
      <AreaEntry
        key={each.id}
        project={project}
        entry={each}
        open={each.id === openId}
        closed={recordPath(project, group.key)}
        depth={depth}
        placing={placing}
        parts={withParts ? (placing?.parts ?? []).flatMap((part) => names.get(part) ?? []) : []}
        onChanged={onChanged}
      />
    );
  };
  const blocks = sectioned ? blocksOf(group.rows, sectioned.sections) : null;
  return (
    <GroupPage project={project} title={group.title} intro={group.intro} facts={factsOf(group)}>
      {area !== undefined && !changing && (
        <SectionTools
          entries={group.rows.length}
          sectioned={sectioned}
          action={action}
          onPropose={() => write((at) => proposeSections(project, at))}
          onAccept={() => sectioned && save(sectioned.sections)}
          onChange={() => setChanging(true)}
          onDrop={() => write((at) => dropSections(project, at))}
        />
      )}
      {changing && sectioned ? (
        <SectionEditor
          rows={group.rows}
          sections={sectioned.sections}
          saving={action.pending}
          onSave={save}
          onCancel={() => setChanging(false)}
        />
      ) : blocks ? (
        <>
          <nav class="section-contents" aria-label="Sections">
            {blocks.map((block, at) => (
              <button
                key={block.name}
                type="button"
                onClick={() => document.getElementById(anchor(at))?.scrollIntoView()}
              >
                {block.name ?? "Not in a section"} · {count(block.rows.length, "entry", "entries")}
              </button>
            ))}
          </nav>
          {blocks.map((block, at) => (
            <section key={block.name} id={anchor(at)} class="area-section">
              <h3>
                {block.name ?? "Not in a section"}{" "}
                <span class="meta">{count(block.rows.length, "entry", "entries")}</span>
              </h3>
              <ol class="rows">{block.rows.map(entry)}</ol>
            </section>
          ))}
        </>
      ) : (
        <ol class="rows">{group.rows.map(entry)}</ol>
      )}
    </GroupPage>
  );
}
