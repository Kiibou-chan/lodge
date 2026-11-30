import { useEffect, useRef } from "preact/hooks";
import { useLocation } from "wouter-preact";
import { Memory, useRemembered } from "../../parts/Memory.tsx";
import { Split } from "../../parts/Split.tsx";
import { ALL, useScope } from "../../state/scope.ts";
import { items, loadError, loaded } from "../../state/waiting.ts";
import { FilterBar } from "./FilterBar.tsx";
import { present, projectChoices } from "./filters.ts";
import { itemKey } from "./kinds.ts";
import { NeedGroup } from "./NeedGroup.tsx";
import { type GroupView, grouped, PLAIN_VIEW, toggled, visible } from "./needs.ts";
import { useListKeys } from "./useListKeys.ts";
import { WaitingDetail } from "./WaitingDetail.tsx";

// Below this width the list and the open item take turns.
const WIDE = matchMedia("(min-width: 761px)");
const pathOf = (key: string) => `/waiting/${encodeURIComponent(key)}`;

// The list beside the open item; at phone width, one of the two.
export function WaitingScreen({ selected }: { readonly selected: string | undefined }) {
  const [, navigate] = useLocation();
  const scope = useScope();
  const [chosen, setProject] = useRemembered<string | null>(
    `waiting/project/${scope ?? ALL}`,
    null,
  );
  const [view, setView] = useRemembered<GroupView>(`waiting/groups/${scope ?? ALL}`, PLAIN_VIEW);
  const all = items.value.filter((item) => scope === null || item.project === scope);
  const project = present(all, chosen);
  const key = selected === undefined ? null : decodeURIComponent(selected);
  const open = all.find((item) => itemKey(item) === key) ?? null;
  const groups = grouped(all.filter((item) => project === null || item.project === project)).map(
    (group) => ({ group, rows: visible(group, view, key) }),
  );
  // The rows on the page from the top down, which J and K move through.
  const shown = groups.flatMap(({ rows }) => rows);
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
            chosen={project}
            onChoose={setProject}
          />
          {loadError.value && (
            <p class="error" role="alert">
              The waiting list could not be read: {loadError.value}
            </p>
          )}
          {loaded.value && all.length === 0 && !loadError.value && (
            <p class="empty">Nothing waits for you.</p>
          )}
          {groups.map(({ group, rows }) => (
            <NeedGroup
              key={group.need.id}
              group={group}
              shown={rows}
              folded={view.folded.includes(group.need.id)}
              open={open}
              onFold={() => setView({ ...view, folded: toggled(view.folded, group.need.id) })}
              onLength={() => setView({ ...view, full: toggled(view.full, group.need.id) })}
            />
          ))}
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
