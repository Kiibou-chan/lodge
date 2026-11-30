import { useEffect, useRef } from "preact/hooks";
import type { Message } from "../../api/sessions.ts";
import { Age } from "../../parts/Age.tsx";
import { Markdown } from "../../parts/Markdown.tsx";
import { person } from "../../state/person.ts";

interface Props {
  readonly project: string;
  readonly agent: string;
  readonly messages: readonly Message[];
}
interface TurnProps {
  readonly project: string;
  readonly agent: string;
  readonly message: Pick<Message, "by" | "text" | "at">;
}
// One message, under who wrote it and when.
export function Turn({ project, agent, message }: TurnProps) {
  return (
    <>
      <span class="meta">
        <strong>{message.by === "person" ? (person.value ?? "You") : agent}</strong> ·{" "}
        <Age at={message.at} />
      </span>
      {message.by === "person" ? (
        <p class="message-text">{message.text}</p>
      ) : (
        <Markdown text={message.text} project={project} />
      )}
    </>
  );
}
// What the session and the person wrote to each other, oldest first; a new message is scrolled to.
export function Conversation({ project, agent, messages }: Props) {
  const end = useRef<HTMLLIElement>(null);
  // A message that arrives is scrolled to; the page does not move when it is first drawn.
  const seen = useRef(messages.length);
  useEffect(() => {
    if (messages.length > seen.current) end.current?.scrollIntoView({ block: "nearest" });
    seen.current = messages.length;
  }, [messages.length]);
  if (messages.length === 0) return <p class="meta">Nothing was written to or by this session.</p>;
  return (
    <ol class="conversation">
      {messages.map((message) => (
        <li key={message.at + message.by} class="turn" data-by={message.by}>
          <Turn project={project} agent={agent} message={message} />
        </li>
      ))}
      <li ref={end} aria-hidden="true" />
    </ol>
  );
}
