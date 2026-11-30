import { Link } from "wouter-preact";
import { chatOrigin } from "../../api/chat.ts";
import { Ref } from "../../parts/Ref.tsx";
import { boardPath, chatPath } from "../../parts/taskPaths.ts";
import { useLoad } from "../../parts/useLoad.ts";

interface Props {
  readonly project: string;
  readonly task: string;
}
// Where a task came from, for one that the project chat or the roadmap made: the way back, and
// what the chat had settled, which is what the task rests on.
export function FromChat({ project, task }: Props) {
  const origin = useLoad(() => chatOrigin(project, task), [project, task]);
  if (!origin.data) return null;
  const { part, records } = origin.data;
  return (
    <section>
      <h3>{part === null ? "From the project chat" : "From the roadmap"}</h3>
      <p class="meta">
        {part === null
          ? "This task was created in the project chat. "
          : `This is the plan for the part “${part}”. `}
        {part !== null && <Link href={boardPath(project)}>Open the roadmap</Link>}
        {part !== null && " · "}
        <Link href={chatPath(project)}>Open the chat</Link>
      </p>
      {records.length > 0 && (
        <p class="label">{part === null ? "Recorded in the chat" : "Recorded for this part"}</p>
      )}
      {records.length > 0 && (
        <ul class="cards">
          {records.map((each) => (
            <li key={each.record} class="card">
              <Ref project={project} id={each.record} title={each.title} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
