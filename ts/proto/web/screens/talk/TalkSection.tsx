import { useState } from "preact/hooks";
import type { Planning } from "../../../shared/plans.ts";
import { runOf } from "../../../shared/run.ts";
import { seatOf, talkOf } from "../../../shared/talk.ts";
import { TALK_TASKS, type TalkTask } from "../../../shared/talkCalls.ts";
import { type ChatEvent, setTalkSeat } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { PlanSection } from "../planpage/PlanSection.tsx";
import { TalkAreas } from "./TalkAreas.tsx";
import { TalkBefore } from "./TalkBefore.tsx";
import { TalkExchanges } from "./TalkExchanges.tsx";
import { TalkYours } from "./TalkYours.tsx";
import { LATER_WORDS, standsOf, TASK_WORDS } from "./words.ts";

interface Props {
  readonly project: string;
  readonly planning: Planning;
  // The part or subpart whose plan this is.
  readonly of: string;
  readonly events: readonly ChatEvent[];
  // Whether the plan's session works in its chat now.
  readonly working: boolean;
  readonly onChanged: () => void;
}
// The talks of a plan, one before each task: what each asks the author and assumes for her
// first, then its areas with what was settled in each, what it set aside, and the exchange
// itself, which grows while the page is open.
export function TalkSection({ project, planning, of, events, working, onChanged }: Props) {
  const talks = TALK_TASKS.map((task) => talkOf(events, of, task));
  const next = runOf(planning, of)?.next?.level;
  const current =
    talks.find((talk) => talk.task === next && talk.started) ??
    talks.findLast((talk) => talk.started);
  const [picked, setPicked] = useState<TalkTask | null>(null);
  const seat = seatOf(events, of);
  const action = useAction("Who answers did not change. Try again.");
  const talk = talks.find((each) => each.task === (picked ?? current?.task));
  if (!talk)
    return (
      <PlanSection id="plan-talk" empty>
        <p class="meta">
          No talk has started. The planning session starts one before each task and asks you only
          the questions that are yours.
        </p>
        <TalkBefore talks={talks} />
      </PlanSection>
    );
  const later = Object.entries(LATER_WORDS).flatMap(([task, title]) => {
    const things = talk.later.filter((each) => each.for === task);
    return things.length > 0 ? [{ title, things }] : [];
  });
  return (
    <PlanSection id="plan-talk" stands={standsOf(talk, seat, working)}>
      <div class="talk-bar">
        <div class="talk-tabs" role="tablist" aria-label="The talk before each task">
          {talks.map((each) => (
            <button
              key={each.task}
              type="button"
              role="tab"
              class="talk-tab"
              aria-selected={each.task === talk.task}
              disabled={!each.started}
              onClick={() => setPicked(each.task)}
            >
              {TASK_WORDS[each.task]}
            </button>
          ))}
        </div>
        <span class="talk-seat">
          <span class="meta">
            {seat === "agent" ? "A session answers in your seat." : "You answer in the chat."}
          </span>
          <Button
            variant="quiet"
            disabled={action.pending}
            onClick={() =>
              void action.run(async () => {
                await setTalkSeat(project, of, seat === "agent" ? "author" : "agent");
                onChanged();
              })
            }
          >
            {seat === "agent" ? "Answer yourself" : "Let a session answer"}
          </Button>
        </span>
      </div>
      <Failure of={action} />
      <TalkYours talk={talk} project={project} of={of} onChanged={onChanged} />
      <TalkBefore talks={talks} />
      <TalkAreas talk={talk} />
      {later.length > 0 && (
        <>
          <h3>Set aside for later tasks</h3>
          <div class="talk-later">
            {later.map((group) => (
              <section key={group.title} class="talk-later-group">
                <h4 class="label">{group.title}</h4>
                <ul>
                  {group.things.map((each) => (
                    <li key={each.id}>{each.thing}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
      <TalkExchanges project={project} talk={talk} seat={seat} />
    </PlanSection>
  );
}
