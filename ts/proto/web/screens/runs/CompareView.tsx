import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { Link } from "wouter-preact";
import type { BuildRun, CheckFound } from "../../../shared/runCompare.ts";
import { compareRuns } from "../../api/runs.ts";
import { Age } from "../../parts/Age.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useLoad } from "../../parts/useLoad.ts";
import { buildPath, CHECK_WORDS, OUTCOME_WORDS } from "../build/words.ts";
import { BuildPicker } from "./BuildPicker.tsx";
import { buildName, cameWords, OUTCOME, ranLine, takenWords } from "./compareWords.ts";
import { DiffLines } from "./DiffLines.tsx";
import { runsPath } from "./paths.ts";
import { sumWords } from "./words.ts";

interface Props {
  readonly project: string;
  readonly step: string;
}

// One line of the comparison: what it is, and the same for each build.
function Row({ label, cells }: { label: string; cells: readonly ComponentChildren[] }) {
  return (
    <div class="cmp-row">
      <div class="cmp-label">{label}</div>
      {cells.map((cell, at) => (
        <div key={at} class="cmp-cell">
          {cell}
        </div>
      ))}
    </div>
  );
}

function CheckCell({ found }: { found: CheckFound | undefined }) {
  if (!found) return <span class="meta">Not run</span>;
  const outcome = OUTCOME_WORDS[found.outcome];
  return (
    <>
      <span data-tone={outcome.tone}>{outcome.text}</span>
      {found.found.length > 0 && (
        <ul class="cmp-found">
          {found.found.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
    </>
  );
}

// The builds of one step beside each other: what each ran with and cost, the files each wrote,
// what each one's checks found, and what changed from one to the other.
export function CompareView({ project, step }: Props) {
  const [pair, setPair] = useState<{ a?: string; b?: string }>({});
  const loaded = useLoad(
    () => compareRuns(project, step, pair.a, pair.b),
    [project, step, pair.a, pair.b],
    "The builds of this step did not load",
  );
  if (loaded.error) return <Failure of={loaded} page />;
  const read = loaded.data;
  if (!read) return null;
  const shown = [read.a, read.b].flatMap(
    (run) => read.builds.find((each) => each.run === run) ?? [],
  );
  const heads = shown.map((build) => buildName(read.builds, build.run));
  const each = (cell: (build: BuildRun) => ComponentChildren) => shown.map(cell);
  const files = [...new Set(shown.flatMap((build) => build.files))].sort();
  const checks = [...new Set(shown.flatMap((build) => build.checks.map((c) => c.check)))];
  return (
    <div class="compare-view">
      <nav class="crumbs" aria-label="Where these builds are">
        <Link href={runsPath(project)}>Cost</Link>
        {read.step.plan && ` › ${read.step.plan}`}
      </nav>
      <header>
        <h2>{read.step.name}</h2>
        <p class="meta">{count(read.builds.length, "build")} of this step</p>
      </header>
      {read.builds.length < 2 && (
        <p class="empty">This step was built once. A second build shows here beside the first.</p>
      )}
      {read.builds.length > 2 && (
        <BuildPicker
          builds={read.builds}
          a={read.a}
          b={read.b}
          onPick={(a, b) => setPair({ a, b })}
        />
      )}
      <div class="cmp-table" style={{ "--cmp-columns": shown.length }}>
        <Row
          label=""
          cells={each((build) => (
            <>
              <strong>{buildName(read.builds, build.run)}</strong> <Age at={build.at} ago />
              <Link href={buildPath(project, step, build.run)}>How the build went</Link>
            </>
          ))}
        />
        <Row label="How it started" cells={each((build) => cameWords(read.builds, build))} />
        <Row label="Ran with" cells={each(ranLine)} />
        <Row label="Cost" cells={each((build) => sumWords(build.cost))} />
        <Row
          label="How it ended"
          cells={each((build) => (
            <>
              {OUTCOME[build.outcome]}
              {takenWords(build) && <span class="meta">{takenWords(build)}</span>}
            </>
          ))}
        />
        <Row label="Findings" cells={each((build) => count(build.findings, "finding"))} />
        <h3 class="cmp-section">Files written</h3>
        {files.length === 0 && <p class="meta">Neither build wrote a file.</p>}
        {files.map((file) => (
          <Row
            key={file}
            label={file}
            cells={each((build) =>
              build.files.includes(file) ? "Written" : <span class="meta">Not written</span>,
            )}
          />
        ))}
        <h3 class="cmp-section">Checks at the last checkpoint</h3>
        {checks.length === 0 && <p class="meta">No checkpoint was reached.</p>}
        {checks.map((check) => (
          <Row
            key={check}
            label={CHECK_WORDS[check]}
            cells={each((build) => (
              <CheckCell found={build.checks.find((c) => c.check === check)} />
            ))}
          />
        ))}
      </div>
      {shown.length === 2 && (
        <section>
          <h3>
            What changed from {heads[0]} to {heads[1]}
          </h3>
          <DiffLines diff={read.diff} />
        </section>
      )}
    </div>
  );
}
