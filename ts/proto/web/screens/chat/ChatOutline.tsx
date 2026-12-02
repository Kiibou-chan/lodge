import { Circle, CircleDot, Clock } from "lucide-preact";
import type { ChatView, Point } from "./view.ts";

interface Props {
  readonly chat: ChatView;
  readonly onGo: (item: string) => void;
}
const waits = (point: Point) => point.state !== "settled";

// What the chat went through, as the session headed it, and what it has left open. What it has
// settled stands beside the chat, as records.
export function ChatOutline({ chat, onGo }: Props) {
  const topics = chat.items.filter((item) => item.kind === "topic");
  const open = chat.points.filter((point) => waits(point) && !point.waits);
  const later = chat.points.filter((point) => point.waits);
  const parts = new Map(chat.roadmap.parts.map((part) => [part.id, part.name]));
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
      {open.length > 0 && (
        <>
          <h2 class="label">Open points</h2>
          <ul class="outline-points">
            {open.map((point) => (
              <li key={point.id}>
                {point.state === "open" ? (
                  <Circle size={13} aria-hidden="true" />
                ) : (
                  <CircleDot size={13} aria-hidden="true" />
                )}
                <span>
                  {point.text}
                  {point.discussed && <span class="meta"> · In discussion</span>}
                  {point.answer !== null && (
                    <span class="meta">
                      {" "}
                      · You answered: {point.answer.replaceAll("\n", ", ")}. Not recorded yet.
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {later.length > 0 && (
        <>
          <h2 class="label">Left for later</h2>
          <ul class="outline-points">
            {later.map((point) => (
              <li key={point.id}>
                <Clock size={13} aria-hidden="true" />
                <span>
                  {point.text}
                  <span class="meta">
                    {" "}
                    ·{" "}
                    {parts.has(point.part ?? "")
                      ? `Asked when “${parts.get(point.part ?? "")}” is planned`
                      : "Asked when its part is planned"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
