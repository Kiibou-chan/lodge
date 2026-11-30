import { useState } from "preact/hooks";
import { Redirect, useLocation } from "wouter-preact";
import { listProjects, readOutline, readTimeline, searchRecords } from "../../api/records.ts";
import { recordPath } from "../../parts/RecordLink.tsx";
import { Split } from "../../parts/Split.tsx";
import { useLoad } from "../../parts/useLoad.ts";
import { Outline } from "./Outline.tsx";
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
  const [tab, setTab] = useState<Tab>("Specification");
  const [query, setQuery] = useState("");
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
  const name = project ?? "";
  const wanted = query.trim();
  const outline = useLoad(() => (name ? readOutline(name) : Promise.resolve([])), [name]);
  const timeline = useLoad(() => (name ? readTimeline(name) : Promise.resolve([])), [name]);
  const found = useLoad(
    () => (name && wanted ? searchRecords(name, wanted) : Promise.resolve([])),
    [name, wanted],
  );
  const first = projects.data?.[0];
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
      <fieldset class="chips">
        <legend>Project</legend>
        {(projects.data ?? []).map((each) => (
          <button
            key={each}
            type="button"
            class={each === project ? "on" : undefined}
            onClick={() => navigate(recordPath(each))}
          >
            {each}
          </button>
        ))}
      </fieldset>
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
      </div>
      {wanted ? (
        <RecordList
          project={project}
          records={found.data ?? []}
          openId={openId}
          empty={found.error ?? "Nothing found."}
        />
      ) : tab === "Specification" ? (
        <Outline project={project} areas={outline.data ?? []} openId={openId} />
      ) : (
        <RecordList
          project={project}
          records={timeline.data ?? []}
          openId={openId}
          empty="No decisions yet."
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
          <RecordPage key={openId} project={project} id={openId} onChanged={reloadLists} />
        ) : (
          <p class="empty">Choose a record.</p>
        )
      }
    />
  );
}
