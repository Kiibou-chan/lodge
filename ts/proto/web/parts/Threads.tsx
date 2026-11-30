import type { Thread } from "../api/records.ts";
import { askAbout, replyIn } from "../api/threads.ts";
import { messageTarget } from "../api/writing.ts";
import { person } from "../state/person.ts";
import { answered } from "../state/waiting.ts";
import { Age } from "./Age.tsx";
import { CheckedText } from "./check/CheckedText.tsx";
import { Memory } from "./Memory.tsx";
import { Linked, Ref } from "./Ref.tsx";
import { TextForm } from "./TextForm.tsx";
import { useAction } from "./useAction.ts";

interface Props {
  readonly project: string;
  // The record or task the threads are about.
  readonly about: string;
  readonly threads: readonly Thread[];
  readonly onWritten: () => void;
  // Leaves out the field that opens another thread, where the caller has its own ways to.
  readonly closed?: boolean;
}
function ThreadView({
  project,
  thread,
  onWritten,
}: Pick<Props, "project" | "onWritten"> & {
  readonly thread: Thread;
}) {
  const action = useAction();
  return (
    <article class="thread" id={thread.id}>
      <header class="meta">
        {thread.raises} · {thread.state} · <Ref project={project} id={thread.id} own />
      </header>
      <ol class="messages">
        {thread.messages.map((message, index) => (
          <li key={message.when + message.by}>
            <span class="meta">
              <strong>{message.for ?? message.by}</strong>
              {message.for && ` (written by ${message.by})`}
              {message.where && ` · ${message.where}`} · <Age at={message.when} />
            </span>
            {message.by === person.value || message.for ? (
              <p class="message-text">
                <Linked project={project} text={message.text} />
              </p>
            ) : (
              <CheckedText
                project={project}
                target={messageTarget(thread.id, index)}
                text={message.text}
              >
                {(text) => (
                  <p class="message-text">
                    <Linked project={project} text={text} />
                  </p>
                )}
              </CheckedText>
            )}
          </li>
        ))}
      </ol>
      {thread.state === "open" && (
        <Memory at={`thread/${thread.id}`}>
          <TextForm
            label="Reply"
            submit="Reply"
            action={action}
            onSubmit={async (text) => {
              await answered(replyIn(project, thread.id, person.value ?? "", text));
              onWritten();
            }}
          />
        </Memory>
      )}
      {action.error && <p class="error">{action.error}</p>}
    </article>
  );
}

// The threads about a record or a task, and a field to open another.
export function Threads({ project, about, threads, onWritten, closed }: Props) {
  const action = useAction();
  return (
    <section class="threads">
      <h3>Threads</h3>
      {threads.map((thread) => (
        <ThreadView key={thread.id} project={project} thread={thread} onWritten={onWritten} />
      ))}
      {!closed && (
        <TextForm
          label={threads.length > 0 ? "Another question" : "Ask a question about this"}
          submit="Ask"
          action={action}
          onSubmit={async (text) => {
            await askAbout(project, about, person.value ?? "", text);
            onWritten();
          }}
        />
      )}
      {action.error && <p class="error">{action.error}</p>}
    </section>
  );
}
