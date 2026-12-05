import { Link } from "wouter-preact";
import { count } from "../../parts/count.ts";
import { stepPagePath } from "../../parts/taskPaths.ts";
import { decisionsPath } from "./stageLinks.ts";
import type { DecisionTally, TalkTally } from "./tally.ts";

interface Props {
  readonly project: string;
  readonly of: string;
  readonly talks: TalkTally;
  readonly decisions: DecisionTally;
}
// Two small cards under the stages: the talks before each task, which link to the page whose talk
// is current, and the questions and decisions, which have a page of their own.
export function TallyCards({ project, of, talks, decisions }: Props) {
  return (
    <div class="tally-cards">
      <section class="tally-card">
        <h2>Talks</h2>
        <p>
          {count(talks.done, "talk")} done, {count(talks.assumed, "thing")} assumed for you
        </p>
        {talks.current ? (
          <Link href={stepPagePath(project, of, talks.current)}>Open the current talk</Link>
        ) : (
          <p class="meta">No talk has started.</p>
        )}
      </section>
      <section class="tally-card">
        <h2>Questions and decisions</h2>
        <p>
          {decisions.decided} decided, {decisions.open} open
        </p>
        <Link href={decisionsPath(project, of)}>Open the questions and decisions</Link>
      </section>
    </div>
  );
}
