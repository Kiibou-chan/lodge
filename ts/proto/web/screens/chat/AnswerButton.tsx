import { useChatBox } from "../../parts/chat/chatBox.tsx";

interface Props {
  // The question as the page words it.
  readonly question: string;
}
// Starts an answer to a question of a talk in the chat box, by its words, so that the session
// knows which one is answered. Shows nothing where no chat box is near.
export function AnswerButton({ question }: Props) {
  const add = useChatBox();
  if (!add) return null;
  return (
    <button type="button" class="btn btn-plain" onClick={() => add(`About “${question}”: `)}>
      Answer in the chat
    </button>
  );
}
