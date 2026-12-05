import { Link } from "wouter-preact";
import { Refs } from "../../parts/Refs.tsx";
import { stamp } from "../../parts/stamp.ts";
import { chatPath, planningPath } from "../../parts/taskPaths.ts";
import type { PassedItem } from "./view.ts";

interface Props {
  readonly project: string;
  readonly item: PassedItem;
  // The names of the project's parts, by their IDs.
  readonly parts: ReadonlyMap<string, string>;
}
// A matter that went from a plan's chat to the project's chat, or its answer on the way back, as
// the chat it stands in shows it: what was passed, what the plan needs back, and the way to the
// other chat.
export function PassedLine({ project, item, parts }: Props) {
  const plan = parts.has(item.of)
    ? `the planning chat of “${parts.get(item.of)}”`
    : "a planning chat";
  const label = {
    on: "Passed on to the project's chat",
    answered: "Answer from the project's chat",
    arrived: `Passed on from ${plan}`,
    back: `Answer to ${plan}`,
  }[item.what];
  const inPlan = item.what === "on" || item.what === "answered";
  const asks = item.what === "on" || item.what === "arrived";
  const there = item.there === null ? "" : `#${item.there}`;
  return (
    <div
      class="talk-line passed-line"
      data-what={asks ? "passed" : "answer"}
      title={stamp(item.at)}
    >
      <p class="label">
        {label}
        {asks && <span class="tag">{item.done ? "Answered" : "Waits for an answer"}</span>}
      </p>
      <p>
        <Refs project={project} text={item.text} parts={parts} />
      </p>
      {item.needs !== null && (
        <p class="meta">
          The plan needs: <Refs project={project} text={item.needs} parts={parts} />
        </p>
      )}
      {asks && (
        <p class="meta">
          {inPlan ? (
            <Link href={`${chatPath(project)}${there}`}>Open the project's chat</Link>
          ) : (
            <Link href={`${planningPath(project, item.of)}${there}`}>Open {plan}</Link>
          )}
        </p>
      )}
    </div>
  );
}
