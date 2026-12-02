import { ArrowUp, Check, Milestone } from "lucide-preact";
import { Fragment } from "preact";
import { Link } from "wouter-preact";
import { markSeen } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";
import { Entry, Notice } from "../../parts/chat/Entry.tsx";
import { useFollowEnd } from "../../parts/chat/useFollowEnd.ts";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { stamp } from "../../parts/stamp.ts";
import { boardPath } from "../../parts/taskPaths.ts";
import { ActionLine } from "./ActionLine.tsx";
import { AssumedLine } from "./AssumedLine.tsx";
import { blocksOf } from "./blocks.ts";
import { RoadmapCheckedLine, UnansweredLine } from "./CheckLine.tsx";
import { FollowedMark } from "./FollowedMark.tsx";
import { LookedUpLine } from "./LookedUpLine.tsx";
import { OwnEntry } from "./OwnEntry.tsx";
import { PointsForm } from "./PointsForm.tsx";
import { PointsSoFar } from "./PointsSoFar.tsx";
import { RecordLine } from "./RecordLine.tsx";
import { useSeen } from "./useSeen.ts";
import type { ChatView, Proposed } from "./view.ts";
import { WorkingTurn } from "./WorkingTurn.tsx";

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
}
// The chat, oldest first: what was said, the headings the session gave it, and a line for each
// record and proposal where it came up; at its end, the open points as a form. It opens at its
// end and follows what arrives while it shows it.
export function ChatFlow(props: Props) {
  const { chat, records, picked, onPick, onChanged, onRewind, onRoadmap } = props;
  const { project, items } = chat;
  const open = chat.points.filter((point) => point.state === "open" && !point.waits);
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
  // A part's number on the roadmap as it is now; none for a part that is not on the list.
  const place = new Map(
    chat.roadmap.parts
      .filter((part) => part.state === "on" || part.state === "proposed")
      .map((part, at) => [part.id, at + 1]),
  );
  const inOrder = <T extends { readonly id: string }>(parts: readonly T[]) =>
    [...parts].sort((a, b) => (place.get(a.id) ?? Infinity) - (place.get(b.id) ?? Infinity));
  return (
    <div class="chat-flow" ref={box}>
      {items.length === 0 && (
        <p class="chat-blank">
          No messages yet.
          <br />
          Say what this project is for. The session records what you settle, and asks before it
          changes anything.
        </p>
      )}
      <ol class="log" ref={content}>
        {blocksOf(items).map((item) => {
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
            case "parts":
              return (
                <li key={item.id} class="record-lines">
                  <span class="label">Parts</span>
                  <div>
                    {inOrder(item.items).map((each) => (
                      <Fragment key={each.id}>
                        <Link id={each.id} class="record-line part-line" href={boardPath(project)}>
                          <Milestone size={14} aria-hidden="true" />
                          <span class="part-number">{place.get(each.id)}</span>
                          <span class="part-line-what">
                            <span class="part-line-name">{each.name}</span>{" "}
                            <span class="meta">{each.text}</span>
                          </span>
                          {each.mock && <span class="tag">Needs a mock</span>}
                        </Link>
                        <PartNotes notes={each.notes} />
                      </Fragment>
                    ))}
                  </div>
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
                  <ActionLine
                    project={project}
                    item={item}
                    onChanged={onChanged}
                    onRoadmap={onRoadmap}
                  />
                </li>
              );
          }
        })}
        {chat.state === "working" && open.length > 0 && (
          <li>
            <PointsSoFar points={open} />
          </li>
        )}
        {chat.state === "working" && (
          <li>
            <WorkingTurn chat={chat} />
          </li>
        )}
        {above && chat.state !== "working" && (
          <li>
            <a class="waits-above" href={`#${above.id}`} data-tone="start">
              <ArrowUp size={14} aria-hidden="true" />“{above.title}” · Waiting for your answer
            </a>
          </li>
        )}
        {open.length > 0 && chat.state !== "working" && (
          <li>
            <PointsForm
              project={project}
              points={open}
              parts={new Map(chat.roadmap.parts.map((part) => [part.id, part.name]))}
              onChanged={onChanged}
            />
          </li>
        )}
      </ol>
    </div>
  );
}
