import { Link } from "wouter-preact";
import { type Building, type BuildStep, SHAPE_WORDS } from "../../../shared/building.ts";
import { Markdown } from "../../parts/Markdown.tsx";
import { buildPath } from "../build/words.ts";
import { stepChip } from "./words.ts";

const REPORTED: readonly BuildStep["state"][] = ["asks", "look", "built"];

function Step({ project, step, number, without }: Props & { step: BuildStep; number: number }) {
  const chip = stepChip(step, without);
  return (
    <li class="step" data-state={step.state} data-sub={step.sub ? "" : undefined}>
      <p class="step-head">
        <span class="step-number">{number}</span> <strong>{step.name}</strong>{" "}
        <span class="chip" data-tone={chip.tone}>
          {chip.text}
        </span>
        {step.sub && <span class="tag">Subpart</span>}
      </p>
      {step.waitsFor !== null && step.waitsFor !== SHAPE_WORDS && (
        <p class="meta">Waits for {step.waitsFor}.</p>
      )}
      {step.asks !== null ? (
        <Markdown text={step.asks} />
      ) : (
        step.report !== null && REPORTED.includes(step.state) && <Markdown text={step.report} />
      )}
      {step.run !== null && (
        <Link class="build-link" href={buildPath(project, step.id, step.run)}>
          {step.state === "building" ? "Open the builder's page" : "Open the build report"}
        </Link>
      )}
    </li>
  );
}

interface Props {
  readonly project: string;
  readonly building: Building;
  readonly without: boolean;
}
// The steps of a finished plan with how each builds, in the plan's order. A step's own page has
// what she does to it: sending it back, accepting it, and stopping its builder.
export function BuildingSteps({ project, building, without }: Props) {
  return (
    <ol class="steps">
      {building.steps.map((step, at) => (
        <Step
          key={step.id}
          project={project}
          building={building}
          without={without}
          step={step}
          number={at + 1}
        />
      ))}
    </ol>
  );
}
