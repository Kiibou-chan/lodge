import { Redirect, useLocation } from "wouter-preact";
import { listProjects } from "../../api/records.ts";
import { ChatBoxHere } from "../../parts/chat/chatBox.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { chatPath } from "../../parts/taskPaths.ts";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { ChatScreen } from "./ChatScreen.tsx";

// The place of the chats that belong to no task: one project's chat, chosen by the open project
// or, while all projects show, from the row of projects above it.
interface Props {
  readonly project: string | undefined;
  // The part or subpart whose planning chat is shown, in place of the project's chat.
  readonly thread?: string;
}
export function ChatPlace({ project, thread }: Props) {
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
  const scope = useScope();
  const first = useLastProject("chat", project) ?? projects.data?.[0];
  if (scope && project !== scope) return <Redirect to={chatPath(scope)} />;
  if (project !== undefined && thread !== undefined)
    return (
      <Memory key={`${project}/${thread}`} at={`chat/${project}/${thread}`}>
        <ChatBoxHere>
          <ChatScreen project={project} thread={thread} />
        </ChatBoxHere>
      </Memory>
    );
  if (project === undefined) return first ? <Redirect to={chatPath(first)} /> : null;
  return (
    <Memory key={project} at={`chat/${project}`}>
      <ChatBoxHere>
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
      </ChatBoxHere>
    </Memory>
  );
}
