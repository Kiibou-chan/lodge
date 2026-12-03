import { Link } from "wouter-preact";
import type { SubCard } from "../../../shared/subparts.ts";
import { planPagePath } from "../../parts/taskPaths.ts";
import { STEP_WORDS } from "../plan/words.ts";
import { linesWords, progressOf } from "./words.ts";

export const CARD_WIDTH = 248;
const NAME_LINE = 18;
const CHAR = 7.4;
// The card's height outside its name: padding, the chip line, how far it is, and its lines.
const REST = 96;

// The card's height for its name, which wraps to at most three lines.
export const cardHeight = (name: string) =>
  REST + NAME_LINE * Math.min(3, Math.max(1, Math.ceil((name.length * CHAR) / (CARD_WIDTH - 24))));

interface Props {
  readonly project: string;
  readonly card: SubCard;
  readonly height: number;
  // Whether it carries the contract line picked below the map.
  readonly lit: boolean;
  readonly onHover: (id: string | null) => void;
}
// One subpart, which steps into its plan when pressed: its name, how it stands, how far its own
// plan is, and the lines of the contract above that it carries.
export function SubpartCard({ project, card, height, lit, onHover }: Props) {
  const { step } = card;
  const words = STEP_WORDS[step.state];
  return (
    <foreignObject width={CARD_WIDTH} height={height}>
      <Link
        class="sub-card"
        href={planPagePath(project, step.id)}
        title={step.text}
        data-lit={lit || undefined}
        onMouseEnter={() => onHover(step.id)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(step.id)}
        onBlur={() => onHover(null)}
      >
        <span class="sub-card-name">{step.name}</span>
        <span class="step-chip" data-tone={words.tone}>
          {words.text}
        </span>
        <span class="meta">{progressOf(card)}</span>
        <span class="meta">{linesWords(step.lines.map((line) => line.line))}</span>
      </Link>
    </foreignObject>
  );
}
