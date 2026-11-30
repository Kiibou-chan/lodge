import { type Chat, markSeen } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";
import { Entry, Notice, Working } from "../../parts/chat/Entry.tsx";
import { useFollowEnd } from "../../parts/chat/useFollowEnd.ts";
import { Memory } from "../../parts/Memory.tsx";
import { ActionCard } from "./ActionCard.tsx";
import { RecordCard } from "./RecordCard.tsx";
import { useSeen } from "./useSeen.ts";

interface Props {
  readonly chat: Chat;
  readonly records: ReadonlyMap<string, Shown>;
  readonly onChanged: () => void;
}
// The talk, oldest first: what was said, the headings the session gave it, and the records and
// proposals where they came up. It opens at its end and follows what arrives while it shows it.
export function ChatFlow({ chat, records, onChanged }: Props) {
  const { project, items } = chat;
  const { box, content } = useFollowEnd<HTMLDivElement, HTMLOListElement>();
  const watch = useSeen((ids) => void markSeen(project, ids));
  return (
    <div class="chat-flow" ref={box}>
      {items.length === 0 && (
        <p class="chat-blank">
          Nothing has been said yet.
          <br />
          Say what this project is for. The session writes down what you settle as you go, and asks
          before it does anything with an effect.
        </p>
      )}
      <ol class="log" ref={content}>
        {items.map((item) => {
          switch (item.kind) {
            case "topic":
              return (
                <li key={item.id} id={item.id} class="chat-topic">
                  <h2>{item.title}</h2>
                </li>
              );
            case "message":
              return (
                <li key={item.id} id={item.id}>
                  <Entry project={project} by={item.by} text={item.text} at={item.at} />
                </li>
              );
            case "notice":
              return (
                <li key={item.id} id={item.id}>
                  <Notice text={item.text} at={item.at} />
                </li>
              );
            case "record":
              return (
                <li key={item.id} id={item.id} ref={item.seen ? null : watch}>
                  <Memory at={`card/${item.id}`}>
                    <RecordCard
                      project={project}
                      item={item}
                      shown={records.get(item.record)}
                      onChanged={onChanged}
                    />
                  </Memory>
                </li>
              );
            default:
              return (
                <li key={item.id} id={item.id}>
                  <ActionCard project={project} item={item} onChanged={onChanged} />
                </li>
              );
          }
        })}
        {chat.state === "working" && (
          <li>
            <Working text={chat.status} />
          </li>
        )}
      </ol>
    </div>
  );
}
