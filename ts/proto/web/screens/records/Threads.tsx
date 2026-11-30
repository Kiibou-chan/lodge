import type { Thread } from "../../api/records.ts";
import { askAbout, replyIn } from "../../api/threads.ts";
import { Age } from "../../parts/Age.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";
import { person } from "../../state/person.ts";
import { answered } from "../../state/waiting.ts";

interface Props {
  readonly project: string;
  readonly record: string;
  readonly threads: readonly Thread[];
  readonly onWritten: () => void;
}
function ThreadView({
  project,
  thread,
  onWritten,
}: Omit<Props, "threads" | "record"> & {
  readonly thread: Thread;
}) {
  const action = useAction();
  return (
    <article class="thread" id={thread.id}>
      <header class="meta">
        {thread.raises} · {thread.state} · <code>{thread.id}</code>
      </header>
      <ol class="messages">
        {thread.messages.map((message) => (
          <li key={message.when + message.by}>
            <span class="meta">
              <strong>{message.for ?? message.by}</strong>
              {message.for && ` (written by ${message.by})`}
              {message.where && ` · ${message.where}`} · <Age at={message.when} />
            </span>
            <p class="message-text">{message.text}</p>
          </li>
        ))}
      </ol>
      {thread.state === "open" && (
        <TextForm
          label="Reply"
          submit="Reply"
          action={action}
          onSubmit={async (text) => {
            await answered(replyIn(project, thread.id, person.value ?? "", text));
            onWritten();
          }}
        />
      )}
      {action.error && <p class="error">{action.error}</p>}
    </article>
  );
}

// The threads about a record, and a field to open another.
export function Threads({ project, record, threads, onWritten }: Props) {
  const action = useAction();
  return (
    <section class="threads">
      <h3>Threads</h3>
      {threads.map((thread) => (
        <ThreadView key={thread.id} project={project} thread={thread} onWritten={onWritten} />
      ))}
      <TextForm
        label={threads.length > 0 ? "Another question" : "Ask a question about this"}
        submit="Ask"
        action={action}
        onSubmit={async (text) => {
          await askAbout(project, record, person.value ?? "", text);
          onWritten();
        }}
      />
      {action.error && <p class="error">{action.error}</p>}
    </section>
  );
}
