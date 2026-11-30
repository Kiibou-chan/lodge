import { useEffect, useRef } from "preact/hooks";
import type { Message } from "../../api/sessions.ts";
import { Entry } from "../../parts/chat/Entry.tsx";

interface Props {
  readonly project: string;
  readonly messages: readonly Message[];
}
// What the session and the person wrote to each other, oldest first; a new message is scrolled to.
export function Conversation({ project, messages }: Props) {
  const end = useRef<HTMLLIElement>(null);
  // A message that arrives is scrolled to; the page does not move when it is first drawn.
  const seen = useRef(messages.length);
  useEffect(() => {
    if (messages.length > seen.current) end.current?.scrollIntoView({ block: "nearest" });
    seen.current = messages.length;
  }, [messages.length]);
  if (messages.length === 0) return <p class="meta">Nothing was written to or by this session.</p>;
  return (
    <ol class="log">
      {messages.map((message) => (
        <li key={message.at + message.by}>
          <Entry project={project} by={message.by} text={message.text} at={message.at} />
        </li>
      ))}
      <li ref={end} aria-hidden="true" />
    </ol>
  );
}
