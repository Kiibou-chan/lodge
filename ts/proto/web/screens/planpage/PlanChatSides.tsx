import { CircleHelp, Clock } from "lucide-preact";
import { passedOn } from "../../../shared/passedOn.ts";
import { type Talk, talkOf } from "../../../shared/talk.ts";
import { TALK_NAMES, TALK_TASKS } from "../../../shared/talkCalls.ts";
import type { ChatEvent } from "../../api/chat.ts";
import { Refs } from "../../parts/Refs.tsx";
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
const goTo = (item: string) =>
  document.getElementById(item)?.scrollIntoView({ block: "start", behavior: "smooth" });
const talksOf = ({ events, of }: Props): readonly Talk[] =>
  TALK_TASKS.map((task) => talkOf(events, of, task)).filter((talk) => talk.started);
const partsOf = (chat: ChatView) => new Map(chat.roadmap.parts.map((part) => [part.id, part.name]));

// Beside a planning chat that stands in the middle, at its left: where its talks and proposals
// stand in the chat, and what it has left open for the author.
export function PlanChatOutline(props: Props) {
  const { chat } = props;
  const parts = partsOf(chat);
  const say = (text: string) => <Refs project={chat.project} text={text} parts={parts} />;
  const places = chat.items.flatMap((item) => {
    if (item.kind === "talk" && item.what === "start")
      return [{ id: item.id, title: `Talk before the ${TALK_NAMES[item.task]}` }];
    if (item.kind === "action")
      return [{ id: item.id, title: item.title, state: PROPOSAL[item.state] }];
    if (item.kind === "passed" && item.what === "on")
      return [{ id: item.id, title: "Passed on to the project's chat" }];
    return [];
  });
  const talks = talksOf(props);
  const asked = talks.flatMap((talk) => talk.asked.filter((each) => !each.answered));
  const later = talks.flatMap((talk) => talk.later);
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
          <ul class="outline-points">
            {asked.map((each) => (
              <li key={each.id}>
                <CircleHelp size={13} aria-hidden="true" />
                <span>
                  {say(each.text)}
                  <span class="meta"> · Until you answer: {say(each.would)}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {later.length > 0 && (
        <>
          <h2 class="label">Set aside</h2>
          <ul class="outline-points">
            {later.map((each) => (
              <li key={each.id}>
                <Clock size={13} aria-hidden="true" />
                <span>
                  {say(each.thing)}
                  <span class="meta"> · {LATER_WORDS[each.for]}</span>
                </span>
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
          <ul class="held-things">
            {settled
              .filter((each) => each.area === area)
              .map((each) => (
                <li key={each.id}>
                  <details>
                    <summary>
                      {say(each.thing)}
                      {each.assumption && <span class="tag">Assumed for you</span>}
                    </summary>
                    <p>{say(each.text)}</p>
                    <p class="meta">Rests on: {say(each.source)}</p>
                  </details>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {passed.length > 0 && (
        <section>
          <h2 class="label">Passed on to the project's chat</h2>
          <ul class="held-things">
            {passed.map((each) => (
              <li key={each.id}>
                <button type="button" class="recorded-row" onClick={() => goTo(each.id)}>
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
