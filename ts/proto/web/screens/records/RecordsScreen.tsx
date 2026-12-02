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
import { DecisionGroups } from "./DecisionGroups.tsx";
import { Outline } from "./Outline.tsx";
import { placingsOf } from "./placing.ts";
import { RecordList } from "./RecordList.tsx";
import { RecordPage } from "./RecordPage.tsx";

const TABS = ["Specification", "Decisions"] as const;
type Tab = (typeof TABS)[number];

interface Props {
  readonly project: string | undefined;
  readonly id: string | undefined;
}
// A project's records: the specification outline or the decisions, beside the open record.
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
                onClick={() => setTab(each)}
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
          ? outline.data && (
              <Outline
                project={project}
                areas={outline.data}
                openId={openId}
                placings={placings}
                by={placings.parts.length > 0 ? by : "area"}
              />
            )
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
      open={openId !== null}
      list={list}
      detail={
        openId ? (
          <Memory key={openId} at={`record/${project}/${openId}`}>
            <RecordPage project={project} id={openId} onChanged={reloadLists} />
          </Memory>
        ) : (
          <p class="empty">Choose a record.</p>
        )
      }
    />
  );
}
