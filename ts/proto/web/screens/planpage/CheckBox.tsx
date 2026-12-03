import { count } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import type { Found } from "./checkFound.ts";

const BY_WORDS = { plain: "Plain check", model: "Model's reading" } as const;

// What the plan check finds, at the top of the page: how many, and each with what it is about,
// linked to where that stands; one line where it finds nothing.
export function CheckBox({ found }: { readonly found: readonly Found[] }) {
  if (found.length === 0)
    return <p class="meta plan-check-none">The plan check finds nothing in this plan.</p>;
  return (
    <div class="plan-check" id="plan-check">
      <Fold name="plan-check" open>
        <summary>The plan check finds {count(found.length, "thing")}</summary>
        <ul>
          {found.map((each) => (
            <li key={`${each.href}|${each.text}`}>
              <a href={each.href}>{each.label}</a>
              <span>{each.text}</span>
              <span class="tag">{BY_WORDS[each.by]}</span>
            </li>
          ))}
        </ul>
      </Fold>
    </div>
  );
}
