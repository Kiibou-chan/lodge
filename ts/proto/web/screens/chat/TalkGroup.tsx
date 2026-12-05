import { Clock, Undo2 } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { stamp } from "../../parts/stamp.ts";
import { LATER_WORDS } from "../talk/words.ts";
import { settledMark } from "./settledMark.ts";
import type { TalkLine } from "./talkLines.ts";

type Say = (text: string) => ComponentChildren;
type Grouped = Extract<TalkLine, { what: "settled" | "later" | "withdrawn" }>;

interface Props {
  readonly line: Grouped;
  readonly label: string;
  readonly say: Say;
}
// Things a talk settled, set aside, or took back, as the chat groups records: the label at the
// left, one line for each thing at the right. A settled thing opens to its text and what it
// rests on.
export function TalkGroup({ line, label, say }: Props) {
  return (
    <div class="record-lines talk-group" data-what={line.what} title={stamp(line.at)}>
      <span class="label">{label}</span>
      <div>{rowsOf(line, say)}</div>
    </div>
  );
}

function rowsOf(line: Grouped, say: Say): ComponentChildren {
  switch (line.what) {
    case "settled":
      return line.things.map((each) => {
        const mark = settledMark(each.assumption);
        return (
          <details key={each.key} class="talk-thing">
            <summary class="record-line" data-tone={mark.tone} title={mark.title}>
              <mark.icon size={14} aria-label={mark.title} />
              <span>{say(each.thing)}</span>
              {each.again && <span class="meta">Changed</span>}
            </summary>
            <div class="talk-thing-body">
              {each.assumption && <p class="meta">Assumed for you</p>}
              <p>{say(each.text)}</p>
              <p class="meta">Rests on: {say(each.source)}</p>
            </div>
          </details>
        );
      });
    case "later":
      return line.things.map((each) => (
        <p key={each.id} id={`later-${each.id}`} class="record-line">
          <Clock size={14} aria-hidden="true" />
          <span>
            <span class="meta">{LATER_WORDS[each.for]}:</span> {say(each.thing)}
          </span>
        </p>
      ));
    case "withdrawn":
      return line.things.map((each) => (
        <p key={each} class="record-line">
          <Undo2 size={14} aria-hidden="true" />
          <s>{say(each)}</s>
        </p>
      ));
  }
}
