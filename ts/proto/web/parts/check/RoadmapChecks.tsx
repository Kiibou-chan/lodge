import type { Verdict } from "../../api/chat.ts";
import { count } from "../count.ts";
import { sentence } from "../sentence.ts";

const short = (run: Verdict) =>
  run.outcome === "failed"
    ? "failed"
    : run.outcome === "clean"
      ? "nothing found"
      : count(run.findings.length, "finding");

// A run of the roadmap's check, with who had it run where that is known.
type Run = Verdict & { readonly by?: "person" | "session" };

// How often a roadmap was checked where it was more than once, and how the runs ended, in
// order: "2 runs · 2 findings, then nothing found". Runs that all ended the same are said once.
export function checkedSummary(runs: readonly Verdict[]) {
  const ends = runs.map(short);
  const same = ends.every((end) => end === ends[0]);
  return [
    ...(runs.length > 1 ? [`${runs.length} runs`] : []),
    sentence(same ? (ends[0] ?? "") : ends.join(", then ")),
  ].join(" · ");
}

// What each run of the roadmap's check found, in order.
export function RoadmapChecks({ runs }: { readonly runs: readonly Run[] }) {
  return (
    <div class="check-runs">
      {runs.map((run, at) => (
        <div key={`check-${at + 1}`}>
          {runs.length > 1 && (
            <span class="label">
              Run {at + 1}
              {run.by === "person" && " · Started by you"}
            </span>
          )}
          {run.outcome === "failed" && <p>Check failed. The roadmap is not checked.</p>}
          {run.outcome === "clean" && <p>Nothing found.</p>}
          {run.findings.map((finding) => (
            <p key={finding.text}>{finding.text}</p>
          ))}
        </div>
      ))}
    </div>
  );
}
