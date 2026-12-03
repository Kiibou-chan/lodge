import { useState } from "preact/hooks";
import type { GitLanes, Lane } from "../../../shared/gitLanes.ts";
import { mergeAgain } from "../../api/builds.ts";
import { discardRun } from "../../api/takeback.ts";
import { Age } from "../../parts/Age.tsx";
import { Button } from "../../parts/Button.tsx";
import { count, listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

interface Props {
  readonly project: string;
  readonly lanes: GitLanes;
  readonly picked: string | null;
  readonly onPick: (id: string, step: string) => void;
  readonly onChanged: () => void;
}

// What is not merged yet, in one line.
export function unmergedWords(lanes: GitLanes): string {
  const waiting = lanes.lanes.filter((lane) => lane.unmerged > 0);
  if (waiting.length === 0) return "Everything built is merged into the main line.";
  return `Not merged yet: ${listed(waiting.map((lane) => `“${lane.name}” (${count(lane.unmerged, "step")})`))}.`;
}

function LaneEntry({
  project,
  lane,
  picked,
  onPick,
  onChanged,
}: Omit<Props, "lanes"> & { lane: Lane }) {
  const action = useAction("The merge was not tried again");
  const discarding = useAction("The run was not discarded");
  const [asked, setAsked] = useState<string | null>(null);
  const stopped = lane.stopped ? lane.merges.at(-1) : undefined;
  return (
    <li class="lane-entry">
      <h3>{lane.name}</h3>
      <p class="meta">
        <code>{lane.branch}</code> · {count(lane.commits.length, "commit")}
      </p>
      <ol class="lane-commits">
        {lane.commits.map((each) => {
          const id = `${lane.part}:${each.commit}`;
          return (
            <li key={id}>
              <button
                type="button"
                class={picked === id ? "on" : undefined}
                aria-pressed={picked === id}
                onClick={() => onPick(id, each.step)}
              >
                {each.name}
              </button>{" "}
              <Age at={each.at} ago />
            </li>
          );
        })}
      </ol>
      {stopped && (
        <div class="lane-stopped" role="status">
          <p data-tone="flag">
            {stopped.outcome === "refused"
              ? "The merge did not start."
              : `The merge stopped: ${stopped.files.length > 0 ? listed(stopped.files) : "its files"} changed on the main line as well.`}
          </p>
          <p class="meta">{stopped.text}</p>
          <Button
            disabled={action.pending}
            onClick={() =>
              void action.run(async () => {
                await mergeAgain(project, lane.part);
                onChanged();
              })
            }
          >
            Try the merge again
          </Button>
          <Failure of={action} />
        </div>
      )}
      {lane.kept.map((run) => (
        <div key={run.run} class="lane-kept">
          <p>
            Kept run: {run.text}, taken back <Age at={run.at} ago /> ·{" "}
            {count(run.commits.length, "commit")}
          </p>
          {asked === run.run ? (
            <p>
              <span class="meta">Discarding cannot be undone, and its commits go too. </span>
              <Button
                disabled={discarding.pending}
                onClick={() =>
                  void discarding.run(async () => {
                    await discardRun(project, run.run);
                    setAsked(null);
                    onChanged();
                  })
                }
              >
                Discard for good
              </Button>{" "}
              <Button variant="quiet" onClick={() => setAsked(null)}>
                Keep it
              </Button>
            </p>
          ) : (
            <Button variant="quiet" onClick={() => setAsked(run.run)}>
              Discard
            </Button>
          )}
        </div>
      ))}
      <Failure of={discarding} />
    </li>
  );
}

// The lanes as a list for reading: each part's branch with its steps, a merge that stopped, and
// its kept runs.
export function LanesList(props: Props) {
  return (
    <ul class="lanes-list">
      {props.lanes.lanes.map((lane) => (
        <LaneEntry key={lane.part} {...props} lane={lane} />
      ))}
    </ul>
  );
}
