import { useEffect } from "preact/hooks";
import { Link, useLocation } from "wouter-preact";
import { person } from "../state/person.ts";
import { recall, remember } from "../state/remembered.ts";
import { ALL, useScope } from "../state/scope.ts";
import { items } from "../state/waiting.ts";
import { LookSwitch } from "./LookSwitch.tsx";
import { ProjectSwitch } from "./ProjectSwitch.tsx";
import { PLACES } from "./places.ts";

export function Rail() {
  const [location] = useLocation();
  const scope = useScope();
  const waiting = items.value.filter((item) => scope === null || item.project === scope).length;
  // Each place keeps the address it was left at, so that coming back shows what was open there.
  const left = (place: string) => `left/${scope ?? ALL}${place}`;
  useEffect(() => {
    const place = PLACES.find((each) => location.startsWith(each.path));
    if (place) remember(left(place.path), location);
  }, [location, scope]);
  return (
    <nav class="rail" aria-label="Main sections">
      <ProjectSwitch />
      <ul class="places">
        {PLACES.map((place) => {
          const active = location.startsWith(place.path);
          const count = place.path === "/waiting" ? waiting : 0;
          return (
            <li key={place.path}>
              <Link
                href={active ? place.path : recall(left(place.path), place.path)}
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
      <LookSwitch />
      <div class="rail-foot">{person.value ?? ""}</div>
    </nav>
  );
}
