import { Link } from "wouter-preact";
import { chatOrigin } from "../../api/chat.ts";
import { Ref } from "../../parts/Ref.tsx";
import { chatPath } from "../../parts/taskPaths.ts";
import { useLoad } from "../../parts/useLoad.ts";

interface Props {
  readonly project: string;
  readonly task: string;
}
// Where a task came from, for one that the project chat made: the way back to the chat, and what
// the chat had settled, which is what the task rests on.
export function FromChat({ project, task }: Props) {
  const origin = useLoad(() => chatOrigin(project, task), [project, task]);
  if (!origin.data) return null;
  return (
    <section>
      <h3>From the project chat</h3>
      <p class="meta">
        This task was created in the project chat.{" "}
        <Link href={chatPath(project)}>Open the chat</Link>
      </p>
      {origin.data.records.length > 0 && <p class="label">Settled in the chat</p>}
      {origin.data.records.length > 0 && (
        <ul class="cards">
          {origin.data.records.map((each) => (
            <li key={each.record} class="card">
              <Ref project={project} id={each.record} title={each.title} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
