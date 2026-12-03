import { useState } from "preact/hooks";
import { readChanges } from "../../api/takeback.ts";
import { Age } from "../../parts/Age.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useLoad } from "../../parts/useLoad.ts";

// The letter for what a commit did to a file, in words.
const DID: Readonly<Record<string, string>> = {
  A: "Added",
  M: "Changed",
  D: "Removed",
  R: "Renamed",
  C: "Copied",
};
interface Props {
  readonly project: string;
  readonly step: string;
}

// The commits of a built step, read once the person unfolds them: each with its files and diff.
export function StepChanges({ project, step }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details class="step-changes" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary class="label">What the step changed</summary>
      {open && <StepCommits project={project} step={step} />}
    </details>
  );
}

export function StepCommits({ project, step }: Props) {
  const changes = useLoad(
    () => readChanges(project, step),
    [project, step],
    "The changes could not be read",
  );
  if (changes.error) return <Failure of={changes} />;
  if (changes.data === null) return <p class="meta">Reading the changes…</p>;
  if (changes.data.length === 0) return <p class="meta">No commit of this step is kept.</p>;
  return (
    <>
      {changes.data.map((each) => (
        <div key={each.commit} class="step-commit">
          <p class="meta">
            Commit {each.commit.slice(0, 8)} on {each.branch} · <Age at={each.at} ago /> ·{" "}
            {count(each.files.length, "file")}
          </p>
          <ul class="meta">
            {each.files.map((file) => (
              <li key={file.path}>
                {DID[file.status] ?? "Changed"} {file.path}
              </li>
            ))}
          </ul>
          <pre class="step-diff">{each.diff}</pre>
        </div>
      ))}
    </>
  );
}
