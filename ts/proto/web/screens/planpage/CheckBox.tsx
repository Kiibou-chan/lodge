import { Fold } from "../../parts/Fold.tsx";
import type { Found } from "./checkFound.ts";
import { checkHead, groupFound, opensFor } from "./groupFound.ts";

// What the plan check finds, at the top of the page: findings of one text or kind as one line,
// counted, with what each is about one to a line, linked to where that stands; folded to its head
// line where there are more than three lines; nothing where it finds nothing. A finding of a
// model's reading says so, since the author may overrule it; a plain check is the rule's own and
// needs no tag.
export function CheckBox({ found }: { readonly found: readonly Found[] }) {
  if (found.length === 0) return null;
  const lines = groupFound(found);
  return (
    <div class="plan-check" id="plan-check">
      <Fold name="plan-check" open={opensFor(lines)}>
        <summary>{checkHead(found)}</summary>
        <ul>
          {lines.map(({ lead, text, items, by }) => (
            <li key={`${by}|${items[0].text}`}>
              {items.length === 1 ? (
                <>
                  <a href={items[0].href}>{items[0].label}</a>
                  <span>{text}</span>
                </>
              ) : (
                <>
                  {lead && <span>{lead}</span>}
                  <span>{text}</span>
                  <ul class="check-names">
                    {items.map((each) => (
                      <li key={each.href + each.label}>
                        <a href={each.href}>{each.label}</a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {by === "model" && <span class="tag">Model's reading</span>}
            </li>
          ))}
        </ul>
      </Fold>
    </div>
  );
}
