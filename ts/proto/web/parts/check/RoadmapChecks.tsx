import type { Verdict } from "../../api/chat.ts";
import { count } from "../count.ts";
import { sentence } from "../sentence.ts";

const short = (run: Verdict) =>
  run.outcome === "failed"
    ? "failed"
    : run.outcome === "clean"
      ? "nothing found"
      : count(run.findings.length, "finding");

// How often a roadmap was checked where it was more than once, and how the runs ended, in
// order: "2 times · 2 findings, then nothing found".
export const checkedSummary = (runs: readonly Verdict[]) =>
  [
    ...(runs.length > 1 ? [`${runs.length} times`] : []),
    sentence(runs.map(short).join(", then ")),
  ].join(" · ");

// What each run of the roadmap's check found, in order.
export function RoadmapChecks({ runs }: { readonly runs: readonly Verdict[] }) {
  return (
    <div class="check-runs">
      {runs.map((run, at) => (
        <div key={`check-${at + 1}`}>
          {runs.length > 1 && <span class="label">Check {at + 1}</span>}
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
