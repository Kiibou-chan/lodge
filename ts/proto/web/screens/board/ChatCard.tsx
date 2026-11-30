import { MessagesSquare } from "lucide-preact";
import { Link } from "wouter-preact";
import { sessionsOf } from "../../api/sessions.ts";
import { Age } from "../../parts/Age.tsx";
import { chatPath } from "../../parts/taskPaths.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { stateOf } from "../sessions/states.ts";

// The way from the overview into the project chat, with what was last said in it.
export function ChatCard({ project }: { readonly project: string }) {
  const chats = useLoad(() => sessionsOf(project, null), [project]).data ?? [];
  const live = chats.find((chat) => chat.ended === null);
  const last = live?.messages.at(-1);
  return (
    <Link href={chatPath(project)} class="chat-card" data-tone={live && stateOf(live).tone}>
      <MessagesSquare size={16} aria-hidden="true" />
      <span class="chat-card-title">Project chat</span>
      <span class="meta chat-card-last">
        {live && last ? (
          <>
            {stateOf(live).title} · <Age at={last.at} ago /> · {last.text.split("\n")[0]}
          </>
        ) : (
          "Ask about the project as a whole, or start work that has no task yet."
        )}
      </span>
    </Link>
  );
}
