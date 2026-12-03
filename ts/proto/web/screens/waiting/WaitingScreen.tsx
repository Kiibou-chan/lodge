import { useEffect, useRef } from "preact/hooks";
import { useLocation } from "wouter-preact";
import { Age } from "../../parts/Age.tsx";
import { ListGroup } from "../../parts/group/ListGroup.tsx";
import { useGroups } from "../../parts/group/useGroups.ts";
import { Memory, useRemembered } from "../../parts/Memory.tsx";
import { Split } from "../../parts/Split.tsx";
import { useListKeys } from "../../parts/useListKeys.ts";
import { ALL, useScope } from "../../state/scope.ts";
import { items, loadError, loaded } from "../../state/waiting.ts";
import { FilterBar } from "./FilterBar.tsx";
import { present, projectChoices } from "./filters.ts";
import { HoldsView } from "./HoldsView.tsx";
import { itemKey } from "./kinds.ts";
import { grouped } from "./needs.ts";
import { ViewSwitch, type WaitingView } from "./ViewSwitch.tsx";
import { WaitingDetail } from "./WaitingDetail.tsx";
import { WaitingRow } from "./WaitingRow.tsx";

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
  const view = useGroups(`waiting/${scope ?? ALL}`);
  const all = items.value.filter((item) => scope === null || item.project === scope);
  const project = present(all, chosen);
  const key = selected === undefined ? null : decodeURIComponent(selected);
  const open = all.find((item) => itemKey(item) === key) ?? null;
  const [by, setBy] = useRemembered<WaitingView>("waiting/by", "holds");
  const listed = by === "need" ? all : [];
  const groups = grouped(listed.filter((item) => project === null || item.project === project)).map(
    ({ need, items: inGroup }) => ({
      need,
      inGroup,
      rows: view.folded(need.id)
        ? []
        : view.shortened(need.id, inGroup, (item) => itemKey(item) === key),
    }),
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
            <h1>Waiting</h1>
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
            <p class="empty">
              Nothing is waiting for you. Questions, drafts, and sessions that need you appear here.
            </p>
          )}
          {all.length > 0 && <ViewSwitch chosen={by} onChoose={setBy} />}
          {by === "holds" && (
            <HoldsView
              items={all.filter((item) => project === null || item.project === project)}
              scope={scope}
              open={open}
            />
          )}
          {groups.map(({ need, inGroup, rows }) => (
            <ListGroup
              key={need.id}
              title={need.title}
              facts={
                <>
                  {inGroup.length} · oldest {inGroup[0] && <Age at={inGroup[0].at} />}
                </>
              }
              folded={view.folded(need.id)}
              onFold={() => view.toggleFold(need.id)}
              rest={view.rest(inGroup, rows)}
              onLength={() => view.toggleLength(need.id)}
            >
              <ol class="rows">
                {rows.map((item) => (
                  <WaitingRow key={itemKey(item)} item={item} active={item === open} />
                ))}
              </ol>
            </ListGroup>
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
              {key
                ? "This is no longer waiting for you."
                : "Choose something to answer, or press J."}
            </p>
          )}
        </>
      }
    />
  );
}
