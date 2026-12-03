import { useEffect } from "preact/hooks";
import { Redirect, useLocation } from "wouter-preact";
import { readChat } from "../../api/chat.ts";
import { listProjects, readOutline, readTimeline, searchRecords } from "../../api/records.ts";
import { failureText } from "../../parts/Failure.tsx";
import { type GroupBy, GroupSwitch } from "../../parts/GroupSwitch.tsx";
import { Memory, useRemembered } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { Split } from "../../parts/Split.tsx";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { AreaList } from "./AreaList.tsx";
import { AreaPage } from "./AreaPage.tsx";
import { DecisionGroups } from "./DecisionGroups.tsx";
import { groupOf, groupsOf, isGroupKey } from "./groups.ts";
import { placingsOf } from "./placing.ts";
import { RecordList } from "./RecordList.tsx";
import { RecordPage } from "./RecordPage.tsx";

const TABS = ["Specification", "Decisions"] as const;
type Tab = (typeof TABS)[number];

interface Props {
  readonly project: string | undefined;
  readonly id: string | undefined;
}
// A project's records: the areas of the specification or the decisions, beside the open area or
// record. An entry of the specification opens on its area's page.
export function RecordsScreen({ project, id }: Props) {
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
  const name = project ?? "";
  const [tab, setTab] = useRemembered<Tab>(`records/tab/${name}`, "Specification");
  const [query, setQuery] = useRemembered(`records/query/${name}`, "");
  const wanted = query.trim();
  const outline = useLoad(() => (name ? readOutline(name) : Promise.resolve([])), [name]);
  // A project made in a chat has parts; one that was not has no chat to read.
  const chat = useLoad(
    () => (name ? readChat(name).catch(() => null) : Promise.resolve(null)),
    [name],
  );
  const placings = placingsOf(chat.data ?? null);
  const [by, setBy] = useRemembered<GroupBy>("records/by", "area");
  const timeline = useLoad(() => (name ? readTimeline(name) : Promise.resolve(null)), [name]);
  const found = useLoad(
    () => (name && wanted ? searchRecords(name, wanted) : Promise.resolve([])),
    [name, wanted],
    "The search did not run",
  );
  const grouping = placings.parts.length > 0 ? by : "area";
  const groups = groupsOf(outline.data ?? [], placings, grouping);
  // The group she last read, which an entry of two parts opens in.
  const [last, setLast] = useRemembered(`records/group/${name}`, "");
  const group =
    id === undefined
      ? undefined
      : (groups.find((each) => each.key === id) ?? groupOf(groups, id, last));
  // What was last open under each tab, which switching back to the tab opens again.
  const kept = {
    Specification: useRemembered(`records/open/${name}/specification`, ""),
    Decisions: useRemembered(`records/open/${name}/decisions`, ""),
  } as const;
  // The tab that lists what is open: an area or an entry is the specification's.
  const owner: Tab = id === undefined ? tab : group ? "Specification" : "Decisions";
  useEffect(() => {
    if (group && group.key !== last) setLast(group.key);
    if (!outline.data) return;
    if (owner !== tab) setTab(owner);
    const [was, keep] = kept[owner];
    if (was !== (id ?? "")) keep(id ?? "");
  });
  const scope = useScope();
  const first = useLastProject("records", project) ?? projects.data?.[0];
  if (scope && project !== scope) return <Redirect to={recordPath(scope)} />;
  if (project === undefined) return first ? <Redirect to={recordPath(first)} /> : null;
  const openId = id ?? null;
  const reloadLists = () => {
    outline.reload();
    timeline.reload();
  };
  const list = (
    <>
      <header class="screen-head">
        <h1>Records</h1>
      </header>
      {!scope && (
        <ProjectChips
          projects={projects.data ?? []}
          current={project}
          onChoose={(each) => navigate(recordPath(each))}
        />
      )}
      <div class="list-tools">
        <input
          type="search"
          placeholder="Search records"
          aria-label="Search records"
          value={query}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
        {!wanted && (
          <div class="tabs" role="tablist">
            {TABS.map((each) => (
              <button
                key={each}
                type="button"
                role="tab"
                aria-selected={each === tab}
                class={each === tab ? "on" : undefined}
                onClick={() => {
                  setTab(each);
                  if (each !== tab) navigate(recordPath(project, kept[each][0] || undefined));
                }}
              >
                {each}
              </button>
            ))}
          </div>
        )}
        {!wanted && tab === "Specification" && placings.parts.length > 0 && (
          <GroupSwitch by={by} onBy={setBy} />
        )}
      </div>
      {wanted
        ? (found.data || found.error) && (
            <RecordList
              project={project}
              records={found.data ?? []}
              openId={openId}
              empty={found.error ? failureText(found) : "No record matches your search."}
            />
          )
        : tab === "Specification"
          ? outline.data && <AreaList project={project} groups={groups} open={group?.key ?? null} />
          : timeline.data && (
              <DecisionGroups
                project={project}
                records={timeline.data.items}
                more={timeline.data.more}
                openId={openId}
              />
            )}
    </>
  );
  return (
    <Split
      name="records"
      open={openId !== null && (group !== undefined || !isGroupKey(openId))}
      list={list}
      detail={
        group ? (
          <Memory key={group.key} at={`area/${project}/${group.key}`}>
            <AreaPage
              project={project}
              group={group}
              openId={openId === group.key ? null : openId}
              placings={placings}
              withParts={grouping === "area"}
              onChanged={reloadLists}
            />
          </Memory>
        ) : openId && !isGroupKey(openId) ? (
          <Memory key={openId} at={`record/${project}/${openId}`}>
            <RecordPage project={project} id={openId} onChanged={reloadLists} />
          </Memory>
        ) : (
          <p class="empty">
            {wanted || tab === "Decisions"
              ? "Choose a record."
              : grouping === "part"
                ? "Choose a part of the roadmap to see its entries."
                : "Choose an area to see its entries."}
          </p>
        )
      }
    />
  );
}
