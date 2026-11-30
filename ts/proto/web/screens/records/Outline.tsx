import type { Area } from "../../api/records.ts";
import { Fold } from "../../parts/Fold.tsx";
import { RecordRow } from "./RecordRow.tsx";

interface Props {
  readonly project: string;
  readonly areas: readonly Area[];
  readonly openId: string | null;
}
// A specification with more entries than this opens with its areas folded.
const FOLD_ABOVE = 40;

// The specification: each area with its entries, an entry indented under the one it rests on; the area of the open
// record is unfolded.
export function Outline({ project, areas, openId }: Props) {
  if (areas.length === 0) return <p class="empty">This project has no specification yet.</p>;
  const long = areas.reduce((sum, area) => sum + area.placed.length, 0) > FOLD_ABOVE;
  return (
    <>
      {areas.map((area) => (
        <Fold
          key={area.name}
          name={`area/${project}/${area.name}`}
          class="area"
          open={!long || area.placed.some(({ entry }) => entry.id === openId)}
        >
          <summary>
            <h2>{area.title}</h2>
            <span class="count">{area.placed.length}</span>
          </summary>
          <p class="meta">{area.intro}</p>
          <ol class="rows">
            {area.placed.map(({ entry, depth }) => (
              <RecordRow
                key={entry.id}
                project={project}
                record={entry}
                active={entry.id === openId}
                depth={depth}
                brief
              />
            ))}
          </ol>
        </Fold>
      ))}
    </>
  );
}
