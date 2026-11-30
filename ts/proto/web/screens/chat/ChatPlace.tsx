import { Redirect, useLocation } from "wouter-preact";
import { listProjects } from "../../api/records.ts";
import { Memory } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { chatPath } from "../../parts/taskPaths.ts";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { ChatScreen } from "./ChatScreen.tsx";

// The place of the chats that belong to no task: one project's chat, chosen by the open project
// or, while all projects show, from the row of projects above it.
export function ChatPlace({ project }: { readonly project: string | undefined }) {
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
  const scope = useScope();
  const first = useLastProject("chat", project) ?? projects.data?.[0];
  if (scope && project !== scope) return <Redirect to={chatPath(scope)} />;
  if (project === undefined) return first ? <Redirect to={chatPath(first)} /> : null;
  return (
    <Memory key={project} at={`chat/${project}`}>
      <ChatScreen
        project={project}
        chooser={
          !scope && (
            <ProjectChips
              projects={projects.data ?? []}
              current={project}
              onChoose={(each) => navigate(chatPath(each))}
            />
          )
        }
      />
    </Memory>
  );
}
