import { markSeen } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";
import { Entry, Notice, Working } from "../../parts/chat/Entry.tsx";
import { useFollowEnd } from "../../parts/chat/useFollowEnd.ts";
import { ActionLine } from "./ActionLine.tsx";
import { blocksOf } from "./blocks.ts";
import { RecordLine } from "./RecordLine.tsx";
import { useSeen } from "./useSeen.ts";
import type { ChatView } from "./view.ts";

interface Props {
  readonly chat: ChatView;
  readonly records: ReadonlyMap<string, Shown>;
  // The chat item of the record that is open beside the chat.
  readonly picked: string | null;
  readonly onPick: (item: string) => void;
  readonly onChanged: () => void;
}
// The chat, oldest first: what was said, the headings the session gave it, and and a line for each record
// and proposal where it came up. It opens at its end and follows what arrives while it shows it.
export function ChatFlow({ chat, records, picked, onPick, onChanged }: Props) {
  const { project, items } = chat;
  const { box, content } = useFollowEnd<HTMLDivElement, HTMLOListElement>();
  const watch = useSeen((ids) => void markSeen(project, ids));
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
            case "records":
              return (
                <li key={item.id} class="record-lines">
                  <span class="label">Recorded</span>
                  <div>
                    {item.items.map((each) => (
                      <RecordLine
                        key={each.id}
                        item={each}
                        shown={records.get(each.record)}
                        picked={picked === each.id}
                        onPick={() => onPick(each.id)}
                        watch={each.seen ? null : watch}
                      />
                    ))}
                  </div>
                </li>
              );
            default:
              return (
                <li key={item.id}>
                  <ActionLine project={project} item={item} onChanged={onChanged} />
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
