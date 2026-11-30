import { useRef } from "preact/hooks";
import type { Thread } from "../../api/records.ts";
import { closeThread, replyIn } from "../../api/threads.ts";
import { messageTarget } from "../../api/writing.ts";
import { person } from "../../state/person.ts";
import { answered } from "../../state/waiting.ts";
import { Age } from "../Age.tsx";
import { ChatField } from "../chat/ChatField.tsx";
import { CheckedText } from "../check/CheckedText.tsx";
import { Failure } from "../Failure.tsx";
import { Fold } from "../Fold.tsx";
import { Linked, Ref } from "../Ref.tsx";
import { stamp } from "../stamp.ts";
import { useAction } from "../useAction.ts";

interface Props {
  readonly project: string;
  readonly thread: Thread;
  readonly onWritten: () => void;
}
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && ["TEXTAREA", "INPUT", "BUTTON"].includes(target.tagName);

// What a thread waits for, said in a line: its state is words, not a colour.
function Status({ thread }: { readonly thread: Thread }) {
  const last = thread.messages.at(-1);
  if (thread.state !== "open") return <>Resolved</>;
  if (!last) return <>Open</>;
  const mine = last.by === person.value || last.for === person.value;
  return (
    <>
      {mine ? "Waiting for an answer" : "Answered"} · <Age at={last.when} ago />
    </>
  );
}
function Turns({ project, thread }: Omit<Props, "onWritten">) {
  return (
    <ol class="thread-turns">
      {thread.messages.map((message, index) => {
        const speaker = message.for ?? message.by;
        const mine = speaker === person.value;
        const text = (shown: string) => (
          <p class="body message-text">
            <Linked project={project} text={shown} />
          </p>
        );
        return (
          <li key={message.when + message.by} class={`turn ${mine ? "you" : "other"}`}>
            <span class="who" title={stamp(message.when)}>
              <span class="ini" aria-hidden="true">
                {speaker.slice(0, 1).toUpperCase()}
              </span>
              {mine ? "You" : speaker}
              {message.for && ` (written by ${message.by})`}
              {message.where && ` · ${message.where}`}
            </span>
            {mine || message.for ? (
              text(message.text)
            ) : (
              <CheckedText
                project={project}
                target={messageTarget(thread.id, index)}
                text={message.text}
              >
                {text}
              </CheckedText>
            )}
          </li>
        );
      })}
    </ol>
  );
}

// One thread as a card: what it raises and what it waits for, its turns with the person's at the
// right, and a field to reply in. A resolved thread folds to one line.
// On the card, Enter goes to the reply and R resolves.
export function ThreadCard({ project, thread, onWritten }: Props) {
  const action = useAction("The thread was not changed");
  const card = useRef<HTMLElement>(null);
  const me = person.value ?? "";
  const write = (task: () => Promise<unknown>) =>
    action.run(async () => {
      await answered(task());
      onWritten();
    });
  const resolve = () => write(() => closeThread(project, thread.id, me));
  const head = (
    <>
      <span class="thread-kind">{thread.raises}</span>
      <span class="status">
        <Status thread={thread} />
      </span>
      <Ref project={project} id={thread.id} own />
    </>
  );
  if (thread.state !== "open")
    return (
      <Fold name="resolved" class="thread folded" id={thread.id}>
        <summary class="thead">
          {head}
          <span class="quote">{thread.messages[0]?.text}</span>
        </summary>
        <Turns project={project} thread={thread} />
      </Fold>
    );
  return (
    <article
      class="thread"
      id={thread.id}
      ref={card}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the card takes the keys that act on its thread.
      tabIndex={0}
      onKeyDown={(event) => {
        if (typing(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === "Enter") card.current?.querySelector("textarea")?.focus();
        else if (event.key.toLowerCase() === "r") void resolve();
        else return;
        event.preventDefault();
      }}
    >
      <header class="thead">{head}</header>
      <Turns project={project} thread={thread} />
      <ChatField
        placeholder="Reply…"
        quiet
        working={false}
        onSend={async (text) => {
          await answered(replyIn(project, thread.id, me, text));
          onWritten();
        }}
        beside={
          <button
            type="button"
            class="thread-act"
            title="Resolve the thread (R)"
            disabled={action.pending}
            onClick={() => void resolve()}
          >
            Resolve
          </button>
        }
      />
      <Failure of={action} />
    </article>
  );
}
