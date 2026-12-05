import type { ComponentChildren } from "preact";
import { TALK_NAMES } from "../../../shared/talkCalls.ts";
import { count } from "../../parts/count.ts";
import { Refs, withPartNames } from "../../parts/Refs.tsx";
import { stamp } from "../../parts/stamp.ts";
import { TalkAsked } from "./TalkAsked.tsx";
import { TalkGroup } from "./TalkGroup.tsx";
import { TalkTurn } from "./TalkTurn.tsx";
import type { TalkLine as Line } from "./talkLines.ts";

type Parts = ReadonlyMap<string, string>;

function labelOf(line: Line): string {
  switch (line.what) {
    case "start":
      return `Talk before the ${TALK_NAMES[line.task]}${line.again ? " · continued" : ""}`;
    case "areas":
      return `Areas of the talk · ${line.areas.length}`;
    case "say":
      return line.ran === null ? "The planning session" : `The planning session · ${line.ran}`;
    case "answer":
      return "The session in your seat";
    case "settled":
      return `Settled · ${line.things.length}`;
    case "asked":
      return line.questions.length === 1
        ? "Question for you"
        : `Questions for you · ${line.questions.length}`;
    case "later":
      return `Set aside · ${line.things.length}`;
    case "withdrawn":
      return `Taken back · ${line.things.length}`;
    case "check":
      return `Check of the planning session's turn · ${count(line.findings.length, "finding")}`;
    case "missed":
      return `Review before the talk ended · ${count(line.findings.length, "thing")} not asked`;
    case "done":
      return `Talk before the ${TALK_NAMES[line.task]} · done`;
  }
}

interface Props {
  readonly project: string;
  readonly line: Line;
  // The names of the project's parts, by their IDs.
  readonly parts: Parts;
}
// One line of a talk in the chat of its plan: a label that says who spoke or what happened, and
// with it what was said, settled, or asked.
export function TalkLine({ project, line, parts }: Props) {
  const say = (text: string): ComponentChildren => (
    <Refs project={project} text={text} parts={parts} />
  );
  const label = labelOf(line);
  switch (line.what) {
    case "say":
    case "answer":
      return <TalkTurn project={project} line={line} label={label} parts={parts} />;
    case "settled":
    case "later":
    case "withdrawn":
      return <TalkGroup line={line} label={label} say={say} />;
    case "asked":
      return (
        <TalkAsked
          line={line}
          label={label}
          say={say}
          plain={(text) => withPartNames(text, parts)}
        />
      );
  }
  // A check and a review are their label, which opens to what they found.
  if (line.what === "check" || line.what === "missed")
    return (
      <details class="talk-line" data-what={line.what} title={stamp(line.at)}>
        <summary class="label">{label}</summary>
        <ul>
          {line.findings.map((each) => (
            <li key={each}>{say(each)}</li>
          ))}
        </ul>
      </details>
    );
  return (
    <div
      class="talk-line"
      data-what={line.what}
      data-again={line.what === "start" && line.again ? "" : undefined}
      title={stamp(line.at)}
    >
      <p class="label">{label}</p>
      {line.what === "areas" && (
        <ul class="talk-line-areas">
          {line.areas.map((area) => (
            <li key={area.name} class="tag" data-decides={area.decides}>
              {area.name}
              <span class="meta">
                {area.decides === "author" ? "you decide" : "sessions decide"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {line.what === "done" && line.left.length > 0 && (
        <details>
          <summary>Not asked in the end · {line.left.length}</summary>
          <ul>
            {line.left.map((each) => (
              <li key={each}>{say(each)}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
