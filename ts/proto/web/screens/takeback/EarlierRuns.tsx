import { useState } from "preact/hooks";
import { bringBack, discardRun, readEarlierRuns } from "../../api/takeback.ts";
import { Age } from "../../parts/Age.tsx";
import { Button } from "../../parts/Button.tsx";
import { listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";

interface Props {
  readonly project: string;
  // The plan whose earlier runs are listed; without it every one of the project.
  readonly plan?: string;
  // Told once a run is brought back or discarded.
  readonly onChanged: () => void;
  // A change elsewhere on the page that may have kept a run, so that the list reads again.
  readonly turn?: unknown;
}

// What was taken back and kept: each with when, what went with it, and "Bring back" and
// "Discard", the second asked once more since it cannot be undone.
export function EarlierRuns({ project, plan, onChanged, turn }: Props) {
  const runs = useLoad(
    () => readEarlierRuns(project),
    [project, turn],
    "The earlier runs could not be read",
  );
  const action = useAction("The earlier run was not changed");
  const [asked, setAsked] = useState<string | null>(null);
  const done = (change: () => Promise<unknown>) => async () => {
    await change();
    setAsked(null);
    runs.reload();
    onChanged();
  };
  const shown = (runs.data ?? []).filter((run) => plan === undefined || run.plan === plan);
  if (shown.length === 0 && runs.error === null) return null;
  return (
    <section class="earlier-runs" aria-label="Earlier runs">
      <h3 class="label">Earlier runs</h3>
      <Failure of={runs} />
      <ul>
        {shown.map((run) => (
          <li key={run.id}>
            <span>
              {run.text} · taken back <Age at={run.at} ago />
            </span>
            {run.also.length > 0 && <span class="meta">With it: {listed(run.also)}.</span>}
            <span class="earlier-acts">
              {asked === run.id ? (
                <>
                  <span class="meta">
                    Discarding cannot be undone{run.commits ? ", and its commits go too" : ""}.
                  </span>
                  <Button
                    disabled={action.pending}
                    onClick={() => void action.run(done(() => discardRun(project, run.id)))}
                  >
                    Discard for good
                  </Button>
                  <Button variant="quiet" onClick={() => setAsked(null)}>
                    Keep it
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    disabled={action.pending}
                    onClick={() => void action.run(done(() => bringBack(project, run.id)))}
                  >
                    Bring back
                  </Button>
                  <Button variant="quiet" onClick={() => setAsked(run.id)}>
                    Discard
                  </Button>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      <Failure of={action} />
    </section>
  );
}
