import { count } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import type { Found } from "./checkFound.ts";
import { groupFound } from "./groupFound.ts";

// Folded to its head line from this many lines on.
const OPEN_UP_TO = 3;

// What the plan check finds, at the top of the page: findings of one text as one line, counted,
// with what each is about, linked to where that stands; folded to its head line where there are
// more than three lines; nothing where it finds nothing. A finding of a model's reading says so,
// since the author may overrule it; a plain check is the rule's own and needs no tag.
export function CheckBox({ found }: { readonly found: readonly Found[] }) {
  if (found.length === 0) return null;
  const lines = groupFound(found);
  return (
    <div class="plan-check" id="plan-check">
      <Fold name="plan-check" open={lines.length <= OPEN_UP_TO}>
        <summary>The plan check finds {count(lines.length, "thing")}</summary>
        <ul>
          {lines.map(({ text, items, by }) => (
            <li key={`${by}|${items[0].text}`}>
              {items.length === 1 ? (
                <>
                  <a href={items[0].href}>{items[0].label}</a>
                  <span>{text}</span>
                </>
              ) : (
                <>
                  <span>{text}</span>
                  <span class="check-names">
                    {items.map((each) => (
                      <a key={each.href + each.label} href={each.href}>
                        {each.label}
                      </a>
                    ))}
                  </span>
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
