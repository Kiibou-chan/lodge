import { useEffect, useRef } from "preact/hooks";
import { useLocation } from "wouter-preact";
import { Memory, useRemembered } from "../../parts/Memory.tsx";
import { Split } from "../../parts/Split.tsx";
import { ALL, useScope } from "../../state/scope.ts";
import { items, loadError, loaded } from "../../state/waiting.ts";
import { FilterBar } from "./FilterBar.tsx";
import {
  type Filter,
  matching,
  NO_FILTER,
  present,
  projectChoices,
  toneChoices,
} from "./filters.ts";
import { itemKey } from "./kinds.ts";
import { useListKeys } from "./useListKeys.ts";
import { WaitingDetail } from "./WaitingDetail.tsx";
import { WaitingRow } from "./WaitingRow.tsx";

// Below this width the list and the open item take turns.
const WIDE = matchMedia("(min-width: 761px)");
const pathOf = (key: string) => `/waiting/${encodeURIComponent(key)}`;

// The list beside the open item; at phone width, one of the two.
export function WaitingScreen({ selected }: { readonly selected: string | undefined }) {
  const [, navigate] = useLocation();
  const scope = useScope();
  const [chosen, setFilter] = useRemembered<Filter>(`waiting/filter/${scope ?? ALL}`, NO_FILTER);
  const all = items.value.filter((item) => scope === null || item.project === scope);
  const filter = present(all, chosen);
  const shown = matching(all, filter);
  const key = selected === undefined ? null : decodeURIComponent(selected);
  const open = all.find((item) => itemKey(item) === key) ?? null;
  // Once the open item is answered it leaves the list; the item now at its place opens instead.
  const place = useRef(0);
  const gone = key !== null && open === null && loaded.value;
  useEffect(() => {
    if (open) place.current = shown.indexOf(open);
    if (!gone) return;
    const next = shown[Math.min(place.current, shown.length - 1)];
    navigate(next && WIDE.matches ? pathOf(itemKey(next)) : "/waiting", { replace: true });
  });
  useListKeys(
    (by) => {
      const at = shown.findIndex((item) => itemKey(item) === key);
      const next = shown[at === -1 ? 0 : Math.min(shown.length - 1, Math.max(0, at + by))];
      if (next) navigate(pathOf(itemKey(next)));
    },
    () => navigate("/waiting"),
  );
  return (
    <Split
      name="waiting"
      open={open !== null}
      list={
        <>
          <header class="screen-head">
            <h1>Waiting for you</h1>
            <span class="total">{all.length}</span>
          </header>
          <FilterBar
            name="Project"
            choices={projectChoices(all)}
            chosen={filter.project}
            onChoose={(project) => setFilter({ ...filter, project })}
          />
          <FilterBar
            name="Kind"
            choices={toneChoices(all)}
            chosen={filter.tone}
            onChoose={(tone) => setFilter({ ...filter, tone })}
          />
          {loadError.value && (
            <p class="error" role="alert">
              The waiting list could not be read: {loadError.value}
            </p>
          )}
          {loaded.value && all.length === 0 && !loadError.value && (
            <p class="empty">Nothing waits for you.</p>
          )}
          <ol class="rows">
            {shown.map((item) => (
              <WaitingRow key={itemKey(item)} item={item} active={item === open} />
            ))}
          </ol>
        </>
      }
      detail={
        <>
          {open ? (
            <Memory key={itemKey(open)} at={`waiting/${itemKey(open)}`}>
              <WaitingDetail item={open} />
            </Memory>
          ) : (
            <p class="empty">
              {key ? "This item no longer waits." : "Choose an item, or press J."}
            </p>
          )}
        </>
      }
    />
  );
}
