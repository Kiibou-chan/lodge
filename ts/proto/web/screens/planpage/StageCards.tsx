import { Link } from "wouter-preact";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { buildingPath, stepPagePath } from "../../parts/taskPaths.ts";
import { type Card, openWords } from "./cards.ts";
import { CHAT_NAMES } from "./StepChats.tsx";
import { stagesOf } from "./stages.ts";

interface Props {
  readonly project: string;
  readonly of: string;
  readonly cards: readonly Card[];
}
// One card for each stage of the plan, in a row: its number and name, its state, how much it
// holds, its chat, and its page. The card whose stage waits for the author has the accent border.
export function StageCards({ project, of, cards }: Props) {
  return (
    <ol class="stage-cards" aria-label="The stages of the plan">
      {cards.map((card) => (
        <li key={card.step} class="stage-card" data-state={card.state}>
          <h2>
            <span class="stage-card-number">{card.number}</span> {card.name}
          </h2>
          <p class="stage-card-state">{card.words}</p>
          <p class="stage-card-figure">{card.figure}</p>
          {card.marks.length > 0 && (
            <p class="stage-card-marks" role="img" aria-label={card.figure}>
              {card.marks.map((mark, at) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the marks are positions of steps
                <span key={at} data-mark={mark} />
              ))}
            </p>
          )}
          <p class="stage-card-chat">
            <Link href={`${stepPagePath(project, of, card.step)}?chat`}>
              {CHAT_NAMES[card.step]}
            </Link>
          </p>
          <Link class="btn btn-plain" href={stepPagePath(project, of, card.step)}>
            {openWords(card.step)}
          </Link>
        </li>
      ))}
    </ol>
  );
}

interface BuildProps {
  readonly project: string;
  readonly planning: Planning;
  readonly plan: Plan;
}
// The build as one line: how it stands, and a link to it once the plan has its go.
export function BuildLine({ project, planning, plan }: BuildProps) {
  const build = stagesOf(planning, plan, false).find((stage) => stage.build);
  if (!build) return null;
  const started = plan.state !== "planning" && plan.state !== "proposed";
  return (
    <p class="plan-build" data-state={build.state}>
      <strong>Build</strong> <span>{build.line}</span>
      {started && (
        <Link class="btn btn-plain" href={buildingPath(project, plan.of)}>
          Open the build
        </Link>
      )}
    </p>
  );
}
