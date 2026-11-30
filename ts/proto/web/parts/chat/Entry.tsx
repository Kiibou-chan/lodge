import { Markdown } from "../Markdown.tsx";

interface Props {
  readonly project: string;
  readonly by: "session" | "person";
  readonly text: string;
  readonly at: string;
}
const when = (at: string) => new Date(at).toLocaleString("en-GB");

// One message of a conversation: the person's in a bubble at the right, the session's as plain
// text across the column. The time is in the tooltip.
export function Entry({ project, by, text, at }: Props) {
  return by === "person" ? (
    <div class="entry entry-author" title={when(at)}>
      <p class="message-text">{text}</p>
    </div>
  ) : (
    <div class="entry" title={when(at)}>
      <Markdown text={text} project={project} />
    </div>
  );
}

// The line that stands at the end of a conversation while the session's turn runs.
export function Working({ text }: { readonly text: string }) {
  return (
    <div class="entry working" role="status">
      {text}
      <span class="working-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}
// A quiet line that says what happened to the session, such as a stopped turn.
export function Notice({ text, at }: { readonly text: string; readonly at: string }) {
  return (
    <p class="entry entry-session" title={when(at)}>
      {text}
    </p>
  );
}
