import { MessagesSquare } from "lucide-preact";
import { Link } from "wouter-preact";
import { readChat } from "../../api/chat.ts";
import { Age } from "../../parts/Age.tsx";
import { chatPath } from "../../parts/taskPaths.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { stateOf } from "../sessions/states.ts";

// The way from the overview into the project's chat in its own place, with what was last said.
export function ChatCard({ project }: { readonly project: string }) {
  const chat = useLoad(() => readChat(project), [project]).data;
  const last = chat?.items.findLast((item) => item.kind === "message");
  const state = chat && stateOf({ ended: null, state: chat.state });
  return (
    <Link href={chatPath(project)} class="chat-card" data-tone={last && state?.tone}>
      <MessagesSquare size={16} aria-hidden="true" />
      <span class="chat-card-title">Project chat</span>
      <span class="meta chat-card-last">
        {state && last ? (
          <>
            {state.title} · <Age at={last.at} ago /> · {last.text.split("\n")[0]}
          </>
        ) : (
          "Where work begins: talk an idea through, and the session writes down what you settle."
        )}
      </span>
    </Link>
  );
}
