import type { Chat } from "../../api/chat.ts";

interface Props {
  readonly chat: Chat;
  readonly onGo: (item: string) => void;
}
// What the talk went through, as the session headed it, and what it left open.
export function ChatOutline({ chat, onGo }: Props) {
  const topics = chat.items.filter((item) => item.kind === "topic");
  return (
    <>
      <h2 class="label">Outline</h2>
      {topics.length === 0 && (
        <p class="meta">The session adds headings here as the chat goes on.</p>
      )}
      <ol class="outline-topics">
        {topics.map((topic) => (
          <li key={topic.id}>
            <button type="button" onClick={() => onGo(topic.id)}>
              {topic.title}
            </button>
          </li>
        ))}
      </ol>
      {chat.open.length > 0 && (
        <>
          <h2 class="label">Not settled yet</h2>
          <ul class="outline-open">
            {chat.open.map((each) => (
              <li key={each}>{each}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
