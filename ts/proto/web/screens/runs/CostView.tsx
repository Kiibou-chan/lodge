import { Link } from "wouter-preact";
import { RUN_KINDS, type RunsRead, sumOf } from "../../../shared/runCosts.ts";
import { useRemembered } from "../../parts/Memory.tsx";
import { CostBars, mostOf } from "./CostBars.tsx";
import { byKind, byPart, bySteps } from "./costRows.ts";
import { comparePath } from "./paths.ts";
import { judgingShare, KIND_WORDS, MEASURES, type Measure, runsWords, sumWords } from "./words.ts";

interface Props {
  readonly project: string;
  readonly read: RunsRead;
}
// What a project's runs cost, as stacked bars by part, by step, and by kind of run.
export function CostView({ project, read }: Props) {
  const [measure, setMeasure] = useRemembered<Measure>("measure", "dollars");
  const { runs, names } = read;
  if (runs.length === 0)
    return (
      <p class="empty">
        Each turn of a chat, each builder, each judge, and each merge is listed here with what it
        cost once it has run. Start a plan or a build to fill it.
      </p>
    );
  const parts = byPart(runs, names);
  const steps = bySteps(runs, names);
  const kinds = byKind(runs);
  const stepRows = steps.flatMap((group) => group.rows);
  const share = judgingShare(
    sumOf(runs.filter((run) => run.kind === "building")),
    sumOf(runs.filter((run) => run.kind === "judging")),
  );
  const present = RUN_KINDS.filter((kind) => runs.some((run) => run.kind === kind));
  return (
    <div class="cost-view">
      <p class="cost-total">
        {sumWords(sumOf(runs))} in {runsWords(runs.length)}
        {share && <span>{share}.</span>}
      </p>
      <div class="cost-tools">
        <fieldset class="chips">
          <legend>Bar length</legend>
          {MEASURES.map((each) => (
            <button
              key={each.id}
              type="button"
              class={measure === each.id ? "on" : undefined}
              aria-pressed={measure === each.id}
              onClick={() => setMeasure(each.id)}
            >
              {each.title}
            </button>
          ))}
        </fieldset>
        <ul class="cost-legend" aria-label="Kinds of run">
          {present.map((kind) => (
            <li key={kind}>
              <svg viewBox="0 0 10 10" aria-hidden="true">
                <rect class={`cost-${kind}`} width={10} height={10} />
              </svg>
              {KIND_WORDS[kind]}
            </li>
          ))}
        </ul>
      </div>
      <section>
        <h2>By kind</h2>
        <CostBars rows={kinds} measure={measure} most={mostOf(kinds, measure)} />
      </section>
      <section>
        <h2>By part</h2>
        <CostBars rows={parts} measure={measure} most={mostOf(parts, measure)} />
      </section>
      <section>
        <h2>By step</h2>
        {steps.length === 0 && <p class="empty">No step has been built yet.</p>}
        {steps.map((group) => (
          <div key={group.part} class="cost-group">
            <h3>{group.label}</h3>
            <CostBars
              rows={group.rows}
              measure={measure}
              most={mostOf(stepRows, measure)}
              more={(row) =>
                row.builds > 1 ? (
                  <Link href={comparePath(project, row.key)}>Compare its {row.builds} builds</Link>
                ) : null
              }
            />
          </div>
        ))}
      </section>
    </div>
  );
}
