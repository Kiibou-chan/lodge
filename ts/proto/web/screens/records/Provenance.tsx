import type { Shown } from "../../api/records.ts";
import { Fold } from "../../parts/Fold.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { sentence } from "../../parts/sentence.ts";

interface Props {
  readonly project: string;
  readonly level3: Shown["level3"];
}
// Where a record comes from and what it is tied to: the quote behind it, and its relations.
export function Provenance({ project, level3 }: Props) {
  return (
    <Fold name="provenance" class="level">
      <summary>Where it comes from</summary>
      {level3.quote && (
        <blockquote>
          {level3.quote.text}
          <footer class="meta">
            {level3.quote.where}, {level3.quote.when}
          </footer>
        </blockquote>
      )}
      {level3.workItem && (
        <p class="meta">
          Task <Ref project={project} id={level3.workItem} />
        </p>
      )}
      <dl class="facts">
        {level3.links.map(([label, id, status]) => (
          <>
            <dt key={`${label}${id}`}>{label}</dt>
            <dd>
              <Ref project={project} id={id} />
              {status !== "current" && <span class="status">{sentence(status)}</span>}
            </dd>
          </>
        ))}
      </dl>
      {!level3.quote && level3.links.length === 0 && <p class="meta">No quote or links yet.</p>}
    </Fold>
  );
}
