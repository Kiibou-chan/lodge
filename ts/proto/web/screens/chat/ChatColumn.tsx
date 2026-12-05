import { useState } from "preact/hooks";
import { useLocation } from "wouter-preact";
import { isBuildThread } from "../../../shared/building.ts";
import type { PlanStep } from "../../../shared/planSteps.ts";
import { type Chat, sayInChat, stopTurn } from "../../api/chat.ts";
import { ChatField } from "../../parts/chat/ChatField.tsx";
import { RefChips, useChatRefs, withRefs } from "../../parts/chat/chatRefs.tsx";
import { SessionDot } from "../../parts/chat/SessionDot.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { RunCard } from "../run/RunCard.tsx";
import { agentName } from "../sessions/states.ts";
import { ChatFlow } from "./ChatFlow.tsx";
import { useChatRecords } from "./useChatRecords.ts";
import { useRewind } from "./useRewind.ts";
import type { ChatView } from "./view.ts";
import { WorkingTurn } from "./WorkingTurn.tsx";

// How a chat's session stands, as the head of a chat column says it: what waits for her, what
// the turn is doing, or that it is ready.
export function ChatState({ chat }: { readonly chat: ChatView }) {
  const words =
    chat.state === "asks" || (chat.state === "working" && chat.status !== "")
      ? chat.status
      : undefined;
  return <SessionDot state={chat.state} words={words} />;
}

interface Props {
  // The chat as the page read it, and the view of the thread the column shows.
  readonly read: Chat;
  readonly chat: ChatView;
  // The part or subpart whose planning chat this is; null for the project's chat.
  readonly of: string | null;
  // The step of the plan whose chat this is, where the chat is a step's own: what she writes
  // starts a turn in that step.
  readonly step?: PlanStep;
  readonly onChanged: () => void;
}
// A chat as a column beside a page: its entries with the session's calls as quiet lines, what the
// turn does while it runs, and the chat box with the references the page put into it.
export function ChatColumn({ read, chat, of, step, onChanged }: Props) {
  const { project } = chat;
  const [, navigate] = useLocation();
  const [picked, setPicked] = useState<string | null>(null);
  const records = useChatRecords(project, chat, read);
  const refs = useChatRefs();
  const changed = () => {
    onChanged();
    records.reload();
  };
  const rewind = useRewind(project, of, () => {
    setPicked(null);
    changed();
  });
  return (
    <div class="chat-column">
      <ChatFlow
        chat={chat}
        records={records.shown}
        picked={picked}
        onPick={setPicked}
        onChanged={changed}
        onRewind={(item) => rewind(chat, item)}
        debug={null}
        head={
          of !== null && !isBuildThread(of) ? (
            <RunCard chat={chat} of={of} onChanged={changed} />
          ) : undefined
        }
        onRoadmap={() => navigate(boardPath(project))}
      />
      {chat.state === "working" && <WorkingTurn chat={chat} />}
      <ChatField
        who={agentName(chat.agent)}
        quiet
        working={chat.state === "working"}
        above={<RefChips />}
        onSend={async (text) => {
          await sayInChat(project, withRefs(refs?.refs ?? [], text), of, step);
          refs?.clear();
          onChanged();
        }}
        onStop={async () => {
          await stopTurn(project, of);
          onChanged();
        }}
      />
    </div>
  );
}
