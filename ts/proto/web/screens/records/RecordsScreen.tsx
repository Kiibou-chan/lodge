import { useEffect } from "preact/hooks";
import { Link, Redirect, useLocation } from "wouter-preact";
import { termFor, termsOf, usesOf } from "../../../shared/terms.ts";
import { readChat } from "../../api/chat.ts";
import { listProjects, readDecisions, readOutline, searchRecords } from "../../api/records.ts";
import { failureText } from "../../parts/Failure.tsx";
import { type GroupBy, GroupSwitch } from "../../parts/GroupSwitch.tsx";
import { Memory, useRemembered } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { Split } from "../../parts/Split.tsx";
import { TermsProvider } from "../../parts/term/TermsContext.tsx";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { person } from "../../state/person.ts";
import { useScope } from "../../state/scope.ts";
import { recordMapPath } from "../recordmap/RecordMapScreen.tsx";
import { AreaList } from "./AreaList.tsx";
import { AreaPage } from "./AreaPage.tsx";
import { DecisionList } from "./DecisionList.tsx";
import { DecisionPage } from "./DecisionPage.tsx";
import { decisionGroupOf, decisionGroupsOf, isDecisionGroupKey } from "./decisionGroups.ts";
import { groupOf, groupsOf, isGroupKey } from "./groups.ts";
import { placingsOf } from "./placing.ts";
import { RecordList } from "./RecordList.tsx";
import { RecordPage } from "./RecordPage.tsx";
import { TermList } from "./TermList.tsx";
import { TermPage } from "./TermPage.tsx";

const TABS = ["Specification", "Decisions", "Terms"] as const;
type Tab = (typeof TABS)[number];

interface Props {
  readonly project: string | undefined;
  readonly id: string | undefined;
}
// A project's records: the areas of the specification or the groups of its decisions, beside the
// open group's page. An entry or a decision opens on the page of its group.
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
  const events = chat.data?.events ?? [];
  const terms = termsOf(events);
  const term = id === undefined ? undefined : termFor(terms, id);
  const [by, setBy] = useRemembered<GroupBy>("records/by", "area");
  const decided = useLoad(() => (name ? readDecisions(name) : Promise.resolve([])), [name]);
  const found = useLoad(
    () => (name && wanted ? searchRecords(name, wanted) : Promise.resolve([])),
    [name, wanted],
    "The search did not run",
  );
  const grouping = placings.parts.length > 0 ? by : "area";
  const groups = groupsOf(outline.data ?? [], placings, grouping);
  const deciding = decisionGroupsOf(decided.data ?? [], outline.data ?? [], person.value);
  // The groups she last read, which a record of two groups opens in.
  const [last, setLast] = useRemembered(`records/group/${name}`, "");
  const [lastDeciding, setLastDeciding] = useRemembered(`records/deciding/${name}`, "");
  const group =
    id === undefined || term
      ? undefined
      : (groups.find((each) => each.key === id) ?? groupOf(groups, id, last));
  const decisions =
    id === undefined || group || term
      ? undefined
      : (deciding.find((each) => each.key === id) ?? decisionGroupOf(deciding, id, lastDeciding));
  // What was last open under each tab, which switching back to the tab opens again.
  const kept = {
    Specification: useRemembered(`records/open/${name}/specification`, ""),
    Decisions: useRemembered(`records/open/${name}/decisions`, ""),
  } as const;
  // The tab that lists what is open: an area or an entry is the specification's.
  const owner: Tab =
    id === undefined
      ? tab
      : term
        ? "Terms"
        : group || isGroupKey(id) || (!decisions && id.startsWith("s-"))
          ? "Specification"
          : "Decisions";
  useEffect(() => {
    if (group && group.key !== last) setLast(group.key);
    if (decisions && decisions.key !== lastDeciding) setLastDeciding(decisions.key);
    if (!outline.data || !decided.data) return;
    if (owner !== tab) setTab(owner);
    if (owner === "Terms") return;
    const [was, keep] = kept[owner];
    if (was !== (id ?? "")) keep(id ?? "");
  });
  // A term that was replaced is opened as the term it became.
  useEffect(() => {
    if (term && id !== term.id && project !== undefined)
      navigate(recordPath(project, term.id), { replace: true });
  });
  const scope = useScope();
  const first = useLastProject("records", project) ?? projects.data?.[0];
  if (scope && project !== scope) return <Redirect to={recordPath(scope)} />;
  if (project === undefined) return first ? <Redirect to={recordPath(first)} /> : null;
  const openId = id ?? null;
  // A record that stands in no group, such as a confirmation, has a page of its own.
  const isRecord = openId !== null && !term && !isGroupKey(openId) && !isDecisionGroupKey(openId);
  const titles = new Map(
    (outline.data ?? []).flatMap((area) => area.placed.map(({ entry }) => [entry.id, entry.title])),
  );
  const reloadLists = () => {
    outline.reload();
    decided.reload();
  };
  const list = (
    <>
      <header class="screen-head">
        <h1>Records</h1>
        {project !== undefined && <Link href={recordMapPath(project)}>Show as a map</Link>}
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
                  if (each !== tab)
                    navigate(
                      recordPath(
                        project,
                        each === "Terms" ? undefined : kept[each][0] || undefined,
                      ),
                    );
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
          : tab === "Terms"
            ? chat.data && <TermList project={project} terms={terms} open={term?.id ?? null} />
            : decided.data && (
                <DecisionList project={project} groups={deciding} open={decisions?.key ?? null} />
              )}
    </>
  );
  return (
    <TermsProvider terms={terms}>
      <Split
        name="records"
        open={
          openId !== null &&
          (group !== undefined || decisions !== undefined || term !== undefined || isRecord)
        }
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
          ) : decisions ? (
            <Memory key={decisions.key} at={`area/${project}/${decisions.key}`}>
              <DecisionPage
                project={project}
                group={decisions}
                all={decided.data ?? []}
                me={person.value}
                openId={openId === decisions.key ? null : openId}
                entries={titles}
                onChanged={reloadLists}
              />
            </Memory>
          ) : term ? (
            <TermPage
              key={term.id}
              project={project}
              term={term}
              records={usesOf(events)}
              events={events}
              onChanged={chat.reload}
            />
          ) : openId && isRecord ? (
            <Memory key={openId} at={`record/${project}/${openId}`}>
              <RecordPage project={project} id={openId} onChanged={reloadLists} />
            </Memory>
          ) : (
            <p class="empty">
              {wanted
                ? "Choose a record."
                : tab === "Terms"
                  ? "Choose a term to see what it means."
                  : tab === "Decisions"
                    ? "Choose a group to see its decisions."
                    : grouping === "part"
                      ? "Choose a part of the roadmap to see its entries."
                      : "Choose an area to see its entries."}
            </p>
          )
        }
      />
    </TermsProvider>
  );
}
