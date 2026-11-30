import type { Thread } from "../api/records.ts";
import { askAbout } from "../api/threads.ts";
import { person } from "../state/person.ts";
import { ChatField } from "./chat/ChatField.tsx";
import { Memory } from "./Memory.tsx";
import { ThreadCard } from "./thread/ThreadCard.tsx";

interface Props {
  readonly project: string;
  // The record or task the threads are about.
  readonly about: string;
  readonly threads: readonly Thread[];
  readonly onWritten: () => void;
  // Leaves out the field that opens another thread, where the caller has its own ways to.
  readonly closed?: boolean;
}
// The threads about a record or a task, the open ones first, and a field to open another.
export function Threads({ project, about, threads, onWritten, closed }: Props) {
  const open = threads.filter((thread) => thread.state === "open");
  const resolved = threads.filter((thread) => thread.state !== "open");
  return (
    <section class="threads">
      <h3>
        Threads
        {threads.length > 0 && (
          <span class="meta">
            {" "}
            {open.length} open{resolved.length > 0 && ` · ${resolved.length} resolved`}
          </span>
        )}
      </h3>
      {[...open, ...resolved].map((thread) => (
        <Memory key={thread.id} at={`thread/${thread.id}`}>
          <ThreadCard project={project} thread={thread} onWritten={onWritten} />
        </Memory>
      ))}
      {!closed && (
        <Memory at="thread/new">
          <ChatField
            placeholder={threads.length > 0 ? "Another question…" : "Ask a question about this…"}
            quiet
            working={false}
            onSend={async (text) => {
              await askAbout(project, about, person.value ?? "", text);
              onWritten();
            }}
          />
        </Memory>
      )}
    </section>
  );
}
