import { Check, Circle, CircleDot } from "lucide-preact";
import type { ChatView, Point } from "./view.ts";

interface Props {
  readonly chat: ChatView;
  readonly onGo: (item: string) => void;
  // Opens the record a point was settled by.
  readonly onPick: (item: string) => void;
}
const waits = (point: Point) => point.state !== "settled";

// What the chat went through, as the session headed it; what it has left open; and what it has
// settled, each with the record that settled it.
export function ChatOutline({ chat, onGo, onPick }: Props) {
  const topics = chat.items.filter((item) => item.kind === "topic");
  const open = chat.points.filter(waits);
  const settled = chat.points.filter((point) => !waits(point));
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
          <h2 class="label">Not settled</h2>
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
      {settled.length > 0 && (
        <>
          <h2 class="label">Settled</h2>
          <ul class="outline-points outline-settled">
            {settled.map((point) => {
              const { record } = point;
              return (
                <li key={point.id}>
                  <Check size={13} aria-hidden="true" />
                  {record !== null ? (
                    <button type="button" onClick={() => onPick(record)}>
                      {point.text}
                    </button>
                  ) : (
                    <span>
                      {point.text}
                      <span class="meta"> · No record: {point.reason}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </>
  );
}
