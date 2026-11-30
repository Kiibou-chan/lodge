import type { Area } from "../../api/records.ts";
import { RecordRow } from "./RecordRow.tsx";

interface Props {
  readonly project: string;
  readonly areas: readonly Area[];
  readonly openId: string | null;
}
// The specification: each area with its entries, an entry indented under the one it rests on.
export function Outline({ project, areas, openId }: Props) {
  if (areas.length === 0) return <p class="empty">This project has no specification yet.</p>;
  return (
    <>
      {areas.map((area) => (
        <section key={area.name} class="area">
          <h2>{area.title}</h2>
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
        </section>
      ))}
    </>
  );
}
