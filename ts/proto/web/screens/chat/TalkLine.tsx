import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { TALK_NAMES } from "../../../shared/talkCalls.ts";
import { count } from "../../parts/count.ts";
import { Markdown } from "../../parts/Markdown.tsx";
import { Refs, withPartNames } from "../../parts/Refs.tsx";
import { stamp } from "../../parts/stamp.ts";
import type { TalkLine as Line } from "./talkLines.ts";

// A text longer than this is shown by its start, and opens.
const LONG = 320;
type Parts = ReadonlyMap<string, string>;
const LATER = { plan: "For the rows", shape: "For the shape of the code", build: "For building" };

// A longer text of a talk: its first lines, and all of it once opened.
function Turn({ project, text }: { readonly project: string; readonly text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG;
  return (
    <>
      <div class="talk-line-text" data-cut={long && !open ? "" : undefined}>
        <Markdown text={text} project={project} />
      </div>
      {long && (
        <button
          type="button"
          class="btn btn-plain"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Show less" : "Show all"}
        </button>
      )}
    </>
  );
}

// A plain text of a talk as the chat shows it.
type Say = (text: string) => ComponentChildren;

// The sentences of a check or a review, closed until they are asked for.
function Findings({
  findings,
  show,
  say,
}: {
  readonly findings: readonly string[];
  readonly show: string;
  readonly say: Say;
}) {
  return (
    <details>
      <summary>{show}</summary>
      <ul>
        {findings.map((each) => (
          <li key={each}>{say(each)}</li>
        ))}
      </ul>
    </details>
  );
}

function labelOf(line: Line): string {
  switch (line.what) {
    case "start":
      return `Talk before the ${TALK_NAMES[line.task]}`;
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

function bodyOf(line: Line, project: string, parts: Parts): ComponentChildren {
  const say: Say = (text) => <Refs project={project} text={text} parts={parts} />;
  switch (line.what) {
    case "start":
      return null;
    case "areas":
      return (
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
      );
    case "say":
    case "answer":
      return <Turn project={project} text={withPartNames(line.text, parts)} />;
    case "settled":
      return (
        <ul class="talk-line-things">
          {line.things.map((each) => (
            <li key={each.key}>
              <p>
                <strong>{say(each.thing)}</strong>
                {each.assumption && <span class="tag">Assumed for you</span>}
                {each.again && <span class="tag">Changed</span>}
              </p>
              <p>{say(each.text)}</p>
              <p class="meta">Rests on: {say(each.source)}</p>
            </li>
          ))}
        </ul>
      );
    case "asked":
      return (
        <ul class="talk-line-things">
          {line.questions.map((each) => (
            <li key={each.key}>
              <p>
                <strong>{say(each.text)}</strong>
                {each.again && <span class="tag">Changed</span>}
              </p>
              <p class="meta">Until you answer: {say(each.would)}</p>
            </li>
          ))}
        </ul>
      );
    case "later":
      return (
        <ul class="talk-line-things">
          {line.things.map((each) => (
            <li key={each.thing}>
              <p>
                <span class="meta">{LATER[each.for]}:</span> {say(each.thing)}
              </p>
            </li>
          ))}
        </ul>
      );
    case "withdrawn":
      return (
        <ul class="talk-line-things">
          {line.things.map((each) => (
            <li key={each}>
              <p>{say(each)}</p>
            </li>
          ))}
        </ul>
      );
    case "check":
      return (
        <Findings
          say={say}
          findings={line.findings}
          show={line.findings.length === 1 ? "Show the finding" : "Show the findings"}
        />
      );
    case "missed":
      return <Findings say={say} findings={line.findings} show="Show what was not asked" />;
    case "done":
      return line.left.length === 0 ? null : (
        <Findings
          say={say}
          findings={line.left}
          show={`Not asked in the end · ${line.left.length}`}
        />
      );
  }
}

interface Props {
  readonly project: string;
  readonly line: Line;
  // The names of the project's parts, by their IDs.
  readonly parts: Parts;
}
// One line of a talk in the chat of its plan: a label that says who spoke or what happened, and
// under it what was said, settled, or asked.
export function TalkLine({ project, line, parts }: Props) {
  return (
    <div class="talk-line" data-what={line.what} title={stamp(line.at)}>
      <p class="label">{labelOf(line)}</p>
      {bodyOf(line, project, parts)}
    </div>
  );
}
