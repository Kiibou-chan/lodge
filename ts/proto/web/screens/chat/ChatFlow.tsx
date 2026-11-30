import { useEffect, useRef } from "preact/hooks";
import { type Chat, markSeen } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";
import { Memory } from "../../parts/Memory.tsx";
import { Turn } from "../sessions/Conversation.tsx";
import { agentName } from "../sessions/states.ts";
import { ActionCard } from "./ActionCard.tsx";
import { RecordCard } from "./RecordCard.tsx";
import { useSeen } from "./useSeen.ts";

interface Props {
  readonly chat: Chat;
  readonly records: ReadonlyMap<string, Shown>;
  readonly onChanged: () => void;
}
// The talk, oldest first: what was said, the headings the session gave it, and the records and
// proposals where they came up. It opens at its end and follows what arrives.
export function ChatFlow({ chat, records, onChanged }: Props) {
  const { project, items } = chat;
  const end = useRef<HTMLLIElement>(null);
  // The cards get their height once their records are read, so the end is sought again then.
  const loaded = records.size > 0;
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [items.length, loaded]);
  const watch = useSeen((ids) => void markSeen(project, ids));
  if (items.length === 0)
    return (
      <div class="chat-flow">
        <p class="chat-blank">
          Nothing has been said yet.
          <br />
          Say what this project is for. The session writes down what you settle as you go, and asks
          before it does anything with an effect.
        </p>
      </div>
    );
  return (
    <ol class="chat-flow">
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
              <li key={item.id} id={item.id} class="turn" data-by={item.by}>
                <Turn project={project} agent={agentName(chat.agent)} message={item} />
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
      <li ref={end} aria-hidden="true" />
    </ol>
  );
}
