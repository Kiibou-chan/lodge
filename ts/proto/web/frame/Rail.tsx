import { Link, useLocation } from "wouter-preact";
import { person } from "../state/person.ts";
import { useScope } from "../state/scope.ts";
import { items } from "../state/waiting.ts";
import { ProjectSwitch } from "./ProjectSwitch.tsx";
import { PLACES } from "./places.ts";

export function Rail() {
  const [location] = useLocation();
  const scope = useScope();
  const waiting = items.value.filter((item) => scope === null || item.project === scope).length;
  return (
    <nav class="rail" aria-label="Places">
      <div class="brand">lodge</div>
      <ProjectSwitch />
      <ul class="places">
        {PLACES.map((place) => {
          const active = location.startsWith(place.path);
          const count = place.path === "/waiting" ? waiting : 0;
          return (
            <li key={place.path} class={place.minor ? "minor" : undefined}>
              <Link
                href={place.path}
                class={`place${active ? " active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <place.icon size={18} aria-hidden="true" />
                <span class="place-label">{place.label}</span>
                {count > 0 && <span class="badge">{count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      <div class="rail-foot">{person.value ?? ""}</div>
    </nav>
  );
}
