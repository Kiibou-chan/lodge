import { Link } from "wouter-preact";
import { boardPath } from "../../parts/taskPaths.ts";
import { SessionList } from "../sessions/SessionList.tsx";

// The project chat: sessions that belong to the project and no task.
export function ChatPage({ project }: { readonly project: string }) {
  return (
    <article class="screen task-page chat-page">
      <nav class="crumbs" aria-label="Where this chat is">
        <Link href={boardPath(project)}>{project}</Link>
      </nav>
      <header class="task-head">
        <h1>Project chat</h1>
        <p class="meta">
          A session that belongs to {project} and no task: for questions about the project as a
          whole, and for work that has no task yet.
        </p>
      </header>
      <SessionList project={project} task={null} />
    </article>
  );
}
