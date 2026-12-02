import { elapsed } from "../elapsed.ts";
import { Markdown } from "../Markdown.tsx";
import { stamp } from "../stamp.ts";

interface Props {
  readonly project: string;
  readonly by: "session" | "person";
  readonly text: string;
  readonly at: string;
}

// One message of a conversation: the person's in a bubble at the right, the session's as plain
// text across the column. The time is in the tooltip.
export function Entry({ project, by, text, at }: Props) {
  return by === "person" ? (
    <div class="entry entry-author" title={stamp(at)}>
      <p class="message-text">{text}</p>
    </div>
  ) : (
    <div class="entry" title={stamp(at)}>
      <Markdown text={text} project={project} />
    </div>
  );
}

// The line that stands at the end of a conversation while the session's turn runs, with how
// long the turn has run where `since` and `now` say so.
export function Working({
  text,
  since,
  now,
}: {
  readonly text: string;
  readonly since?: string | undefined;
  readonly now?: number;
}) {
  return (
    <div class="entry working">
      <span role="status">{text}</span>
      <span class="working-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {since !== undefined && now !== undefined && (
        <span class="working-time">{elapsed(now - Date.parse(since))}</span>
      )}
    </div>
  );
}
// A quiet line that says what happened to the session, such as a stopped turn.
export function Notice({ text, at }: { readonly text: string; readonly at: string }) {
  return (
    <p class="entry entry-session" title={stamp(at)}>
      {text}
    </p>
  );
}
