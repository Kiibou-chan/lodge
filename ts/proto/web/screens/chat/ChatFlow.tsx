import { ArrowUp, Check } from "lucide-preact";
import { type ComponentChildren, Fragment } from "preact";
import { useMemo } from "preact/hooks";
import { isBuildThread } from "../../../shared/building.ts";
import { markSeen } from "../../api/chat.ts";
import type { Traced } from "../../api/debug.ts";
import type { Shown } from "../../api/records.ts";
import { Entry, Notice } from "../../parts/chat/Entry.tsx";
import { useFollowEnd } from "../../parts/chat/useFollowEnd.ts";
import { stamp } from "../../parts/stamp.ts";
import { ActionLine } from "./ActionLine.tsx";
import { AssumedLine } from "./AssumedLine.tsx";
import { blocksOf } from "./blocks.ts";
import { RoadmapCheckedLine, UnansweredLine } from "./CheckLine.tsx";
import { DebugRun } from "./DebugRun.tsx";
import { placeDebug } from "./debugPlaces.ts";
import { FollowedMark } from "./FollowedMark.tsx";
import { LookedUpLine } from "./LookedUpLine.tsx";
import { OwnEntry } from "./OwnEntry.tsx";
import { PassedLine } from "./PassedLine.tsx";
import { PlanningLine } from "./PlanningLine.tsx";
import { PointsForm } from "./PointsForm.tsx";
import { PointsSoFar } from "./PointsSoFar.tsx";
import { usePointsInBox } from "./pointsInBox.ts";
import { RecordLine } from "./RecordLine.tsx";
import { TalkLine } from "./TalkLine.tsx";
import { useSeen } from "./useSeen.ts";
import type { ChatView, Proposed } from "./view.ts";

interface Props {
  readonly chat: ChatView;
  readonly records: ReadonlyMap<string, Shown>;
  // The chat item of the record that is open beside the chat.
  readonly picked: string | null;
  readonly onPick: (item: string) => void;
  readonly onChanged: () => void;
  // Takes the chat back to just before one of the person's entries.
  readonly onRewind: (item: string) => Promise<unknown>;
  // Brings the roadmap beside the chat into view.
  readonly onRoadmap: () => void;
  // What the models did for the chat, shown between its entries; null while the debug view is off.
  readonly debug: readonly Traced[] | null;
  // What stands above the entries, as a planning chat has it.
  readonly head?: ComponentChildren;
}
const atOf = (items: readonly { readonly at: string }[]) => items[0]?.at ?? "";
// The chat, oldest first: what was said, the headings the session gave it, and a line for each
// record and proposal where it came up; at its end, the open points as a form. It opens at its
// end and follows what arrives while it shows it. Where the box at the top of the page carries the
// form, the open points show without it.
export function ChatFlow(props: Props) {
  const { chat, records, picked, onPick, onChanged, onRewind, onRoadmap, debug, head } = props;
  const { project, items } = chat;
  const open = chat.points.filter((point) => point.state === "open" && !point.waits);
  const pointsBox = usePointsInBox();
  // A proposal that waits further up, where later items hide it. A roadmap stands beside the chat.
  const asked = items.findLast(
    (item): item is Proposed =>
      item.kind === "action" && item.state === "asks" && item.operation !== "roadmap",
  );
  const above = asked && items.at(-1) !== asked ? asked : null;
  const back = (item: { id: string; rewindable: boolean }) =>
    item.rewindable ? () => onRewind(item.id) : undefined;
  const { box, content } = useFollowEnd<HTMLDivElement, HTMLOListElement>();
  const watch = useSeen((ids) => void markSeen(project, ids));
  const blocks = blocksOf(items);
  const parts = useMemo(
    () => new Map(chat.roadmap.parts.map((part) => [part.id, part.name])),
    [chat.roadmap.parts],
  );
  const places = useMemo(
    () =>
      debug &&
      placeDebug(
        blocks.map((block) => ({ id: block.id, at: "at" in block ? block.at : atOf(block.items) })),
        debug,
      ),
    [debug, items],
  );
  const rowOf = (item: (typeof blocks)[number]) => {
    switch (item.kind) {
      case "topic":
        return (
          <li key={item.id} id={item.id} class="chat-topic">
            <h2>{item.title}</h2>
          </li>
        );
      case "message":
        return item.by === "session" ? (
          <li key={item.id} id={item.id} class="followed-entry">
            <Entry project={project} by={item.by} text={item.text} at={item.at} />
            <FollowedMark follows={item.follows} />
          </li>
        ) : (
          <li key={item.id} id={item.id}>
            <OwnEntry onRewind={back(item)}>
              <Entry project={project} by={item.by} text={item.text} at={item.at} />
            </OwnEntry>
          </li>
        );
      case "answers":
        return (
          <li key={item.id} id={item.id}>
            <OwnEntry onRewind={back(item)} what="answers">
              <dl class="entry entry-author answers" title={stamp(item.at)}>
                {item.answers.map((answer) => (
                  <div key={answer.question}>
                    <dt class="answer-question">{answer.question}</dt>
                    {answer.picks.map((pick) => (
                      <dd key={pick} class="answer-pick">
                        <Check size={13} aria-label="Chosen" />
                        {pick}
                      </dd>
                    ))}
                    {answer.own !== "" && <dd class="answer-text">{answer.own}</dd>}
                  </div>
                ))}
              </dl>
            </OwnEntry>
          </li>
        );
      case "looked-up":
        return (
          <li key={item.id} id={item.id}>
            <LookedUpLine item={item} />
          </li>
        );
      case "notice":
        return (
          <li key={item.id} id={item.id}>
            <Notice text={item.text} at={item.at} />
          </li>
        );
      case "passed":
        return (
          <li key={item.id} id={item.id}>
            <PassedLine project={project} item={item} parts={parts} />
          </li>
        );
      case "talk":
        return (
          <li key={item.id} id={item.id}>
            <TalkLine project={project} line={item} parts={parts} onChanged={onChanged} />
          </li>
        );
      case "records":
        return (
          <li key={item.id} class="record-lines">
            <span class="label">Recorded</span>
            <div>
              {item.items.map((each) => (
                <RecordLine
                  key={each.id}
                  project={project}
                  item={each}
                  onChanged={onChanged}
                  shown={records.get(each.record)}
                  picked={picked === each.id}
                  onPick={() => onPick(each.id)}
                  watch={each.seen ? null : watch}
                />
              ))}
            </div>
          </li>
        );
      case "assumed":
        return (
          <li key={item.id} class="record-lines">
            <span class="label">Assumed</span>
            <div>
              <p class="meta assumed-hint">
                The session assumed these, as they change only how the project is built.
              </p>
              {item.items.map((each) => (
                <AssumedLine
                  key={each.id}
                  project={project}
                  record={each.record}
                  open={
                    chat.state !== "working" &&
                    !each.replaced &&
                    records.get(each.record)?.confirmable === true
                  }
                  onChanged={onChanged}
                >
                  <RecordLine
                    project={project}
                    item={each}
                    onChanged={onChanged}
                    shown={records.get(each.record)}
                    picked={picked === each.id}
                    onPick={() => onPick(each.id)}
                    watch={each.seen ? null : watch}
                  />
                </AssumedLine>
              ))}
            </div>
          </li>
        );
      case "run":
        return (
          <li key={item.id}>
            {chat.thread === null && <PlanningLine chat={chat} part={item.part} />}
          </li>
        );
      case "checked":
        return (
          <li key={item.id}>
            <RoadmapCheckedLine project={project} item={item} onChanged={onChanged} />
          </li>
        );
      case "unanswered":
        return (
          <li key={item.id}>
            <UnansweredLine item={item} />
          </li>
        );
      default:
        return (
          <li key={item.id}>
            <ActionLine chat={chat} item={item} onChanged={onChanged} onRoadmap={onRoadmap} />
          </li>
        );
    }
  };
  return (
    <div class="chat-flow" ref={box}>
      {head}
      {items.length === 0 && !head && (
        <p class="chat-blank">
          No messages yet.
          <br />
          {isBuildThread(chat.thread)
            ? "The coordinator starts the builders, answers their questions, and asks you what it cannot answer. Press Start building to begin."
            : "Say what this project is for. The session records what you settle, and asks before it changes anything."}
        </p>
      )}
      <ol class="log" ref={content}>
        {blocks.map((item) => (
          <Fragment key={item.id}>
            {places && <DebugRun entries={places.before.get(item.id)} results={places.results} />}
            {rowOf(item)}
          </Fragment>
        ))}
        {places && <DebugRun entries={places.after} results={places.results} />}
        {chat.state === "working" && open.length > 0 && (
          <li>
            <PointsSoFar points={open} />
          </li>
        )}
        {above && chat.state !== "working" && (
          <li>
            <a class="waits-above" href={`#${above.id}`} data-tone="start">
              <ArrowUp size={14} aria-hidden="true" />
              {/[“”]/u.test(above.title) ? above.title : `“${above.title}”`}
              {/* A plan's chat says in its head that a proposal waits. */}
              {chat.thread === null && " · Waiting for your answer"}
            </a>
          </li>
        )}
        {open.length > 0 && chat.state !== "working" && pointsBox !== null && (
          <li>
            <PointsSoFar points={open} box={pointsBox} />
          </li>
        )}
        {open.length > 0 && chat.state !== "working" && pointsBox === null && (
          <li>
            <PointsForm project={project} points={open} parts={parts} onChanged={onChanged} />
          </li>
        )}
      </ol>
    </div>
  );
}
