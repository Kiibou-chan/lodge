import { CircleHelp, Clock, Forward } from "lucide-preact";
import { useState } from "preact/hooks";
import { isOpen } from "../../../shared/askedBook.ts";
import { passedOn } from "../../../shared/passedOn.ts";
import { type Talk, talkOf } from "../../../shared/talk.ts";
import { TALK_NAMES, TALK_TASKS } from "../../../shared/talkCalls.ts";
import type { ChatEvent } from "../../api/chat.ts";
import { Refs, withPartNames } from "../../parts/Refs.tsx";
import { AnswerButton } from "../chat/AnswerButton.tsx";
import { settledMark } from "../chat/settledMark.ts";
import type { ChatView } from "../chat/view.ts";
import { LATER_WORDS } from "../talk/words.ts";

interface Props {
  readonly chat: ChatView;
  readonly events: readonly ChatEvent[];
  // The part or subpart whose planning chat this is.
  readonly of: string;
}
// How a proposal stands, where the outline has to tell two of the same title apart.
const PROPOSAL = {
  asks: "Waiting for your answer",
  done: "Accepted",
  declined: "Not accepted",
  withdrawn: "Replaced",
} as const;
// Scrolls the chat to an item; `unfold` opens the line that opens in it.
const goTo = (item: string, unfold = false) => {
  const target = document.getElementById(item);
  const fold = unfold ? target?.querySelector("details") : null;
  if (fold) fold.open = true;
  target?.scrollIntoView({ block: "start", behavior: "smooth" });
};
const talksOf = ({ events, of }: Props): readonly Talk[] =>
  TALK_TASKS.map((task) => talkOf(events, of, task)).filter((talk) => talk.started);
const partsOf = (chat: ChatView) => new Map(chat.roadmap.parts.map((part) => [part.id, part.name]));

// Beside a planning chat that stands in the middle, at its left: where its talks and proposals
// stand in the chat, and what it has left open for the author.
export function PlanChatOutline(props: Props) {
  const { chat } = props;
  const parts = partsOf(chat);
  const say = (text: string) => <Refs project={chat.project} text={text} parts={parts} />;
  const plain = (text: string) => withPartNames(text, parts);
  const places = chat.items.flatMap((item) => {
    // A talk that goes on after an end keeps its one place.
    if (item.kind === "talk" && item.what === "start" && !item.again)
      return [{ id: item.id, title: `Talk before the ${TALK_NAMES[item.task]}` }];
    if (item.kind === "action")
      return [{ id: item.id, title: item.title, state: PROPOSAL[item.state] }];
    if (item.kind === "passed" && item.what === "on")
      return [{ id: item.id, title: "Passed on to the project's chat" }];
    return [];
  });
  const talks = talksOf(props);
  const asked = talks.flatMap((talk) => talk.asked.filter(isOpen));
  const later = talks.flatMap((talk) => talk.later);
  // The question that is open here.
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <h2 class="label">Outline</h2>
      {places.length === 0 && (
        <p class="meta">Nothing yet. Talks and proposals are listed here once a talk starts.</p>
      )}
      <ol class="outline-topics">
        {places.map((place) => (
          <li key={place.id}>
            <button type="button" onClick={() => goTo(place.id)}>
              {place.title}
              {"state" in place && place.state && <span class="meta"> · {place.state}</span>}
            </button>
          </li>
        ))}
      </ol>
      {asked.length > 0 && (
        <>
          <h2 class="label">Questions for you</h2>
          <ul class="recorded-rows outline-short">
            {asked.map((each) => (
              <li key={each.id} data-open={open === each.id || undefined}>
                <button
                  type="button"
                  class="recorded-row"
                  data-tone="question"
                  aria-expanded={open === each.id}
                  onClick={() => setOpen(open === each.id ? null : each.id)}
                >
                  <CircleHelp size={14} aria-hidden="true" />
                  <span>{say(each.text)}</span>
                </button>
                {open === each.id && (
                  <div class="record-detail">
                    <p class="meta">Until you answer: {say(each.would)}</p>
                    <span class="button-row">
                      <AnswerButton question={plain(each.text)} />
                      <button
                        type="button"
                        class="btn btn-plain"
                        onClick={() => goTo(`asked-${each.id}`, true)}
                      >
                        Show in the chat
                      </button>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {later.length > 0 && (
        <>
          <h2 class="label">Set aside</h2>
          <ul class="recorded-rows outline-short">
            {later.map((each) => (
              <li key={each.id}>
                <button
                  type="button"
                  class="recorded-row"
                  title={`${plain(each.thing)} · ${LATER_WORDS[each.for]}`}
                  onClick={() => goTo(`later-${each.id}`)}
                >
                  <Clock size={14} aria-hidden="true" />
                  <span>{say(each.thing)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// At its right: what its talks settled, by area, and what it passed on to the project's chat.
export function PlanChatHeld(props: Props) {
  const { chat, events, of } = props;
  const parts = partsOf(chat);
  const say = (text: string) => <Refs project={chat.project} text={text} parts={parts} />;
  const settled = talksOf(props).flatMap((talk) => talk.settled);
  const assumed = settled.filter((each) => each.assumption).length;
  const areas = [...new Set(settled.map((each) => each.area))];
  const passed = passedOn(events).filter((each) => each.of === of);
  // The settled thing that is open here.
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <h2 class="label">Settled in the talks</h2>
      <p class="meta">
        {settled.length === 0
          ? "Nothing yet. A talk lists here what it settles."
          : [`${settled.length} settled`, assumed > 0 && `${assumed} assumed for you`]
              .filter(Boolean)
              .join(" · ")}
      </p>
      {areas.map((area) => (
        <section key={area}>
          <h3>
            {area} <span class="meta">{settled.filter((each) => each.area === area).length}</span>
          </h3>
          <ul class="recorded-rows">
            {settled
              .filter((each) => each.area === area)
              .map((each) => {
                const mark = settledMark(each.assumption);
                const opened = open === each.id;
                return (
                  <li key={each.id} data-open={opened || undefined}>
                    <button
                      type="button"
                      class="recorded-row"
                      data-tone={mark.tone}
                      aria-expanded={opened}
                      onClick={() => setOpen(opened ? null : each.id)}
                    >
                      <mark.icon size={14} aria-label={mark.title} />
                      <span>{say(each.thing)}</span>
                    </button>
                    {opened && (
                      <div class="record-detail">
                        <p>{say(each.text)}</p>
                        <p class="meta">Rests on: {say(each.source)}</p>
                      </div>
                    )}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
      {passed.length > 0 && (
        <section>
          <h2 class="label">Passed on to the project's chat</h2>
          <ul class="recorded-rows outline-short">
            {passed.map((each) => (
              <li key={each.id}>
                <button type="button" class="recorded-row" onClick={() => goTo(each.id)}>
                  <Forward size={14} aria-hidden="true" />
                  <span>
                    {say(each.text)}
                    <span class="meta">
                      {" "}
                      · {each.answer === null ? "Waits for an answer" : "Answered"}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
