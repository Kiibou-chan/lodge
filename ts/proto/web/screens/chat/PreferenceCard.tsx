import { useState } from "preact/hooks";
import { answerPreference } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import type { ChatView } from "./view.ts";

interface Props {
  readonly chat: ChatView;
  readonly onChanged: () => void;
  // Drawn pinned over the message field, where the window is too narrow for the side: folded to
  // one line until it is opened.
  readonly pinned?: boolean;
}
// A working preference the session suggests, beside the chat: a field that holds the sentence,
// which she changes to her own wording and keeps for all projects or for this one, or does not
// keep. Nothing where no suggestion waits.
export function PreferenceCard({ chat, onChanged, pinned = false }: Props) {
  const { offered, project } = chat;
  if (!offered) return null;
  // A later suggestion starts the field anew.
  return <Offer key={offered.id} {...{ project, offered, onChanged, pinned }} />;
}

interface OfferProps {
  readonly project: string;
  readonly offered: NonNullable<ChatView["offered"]>;
  readonly onChanged: () => void;
  readonly pinned: boolean;
}
function Offer({ project, offered, onChanged, pinned }: OfferProps) {
  const action = useAction("The preference was not kept");
  const leaving = useAction("The suggestion was not set aside");
  const [text, setText] = useState(offered.text);
  const busy = action.pending || leaving.pending;
  const answer = (of: typeof action, keep: "all" | "project" | null) => () =>
    void of.run(async () => {
      await answerPreference(project, offered.id, keep, text.trim());
      onChanged();
    });
  const body = (
    <form onSubmit={(event) => event.preventDefault()}>
      <textarea
        rows={2}
        value={text}
        aria-label="Working preference"
        onInput={(event) => setText(event.currentTarget.value)}
      />
      <p class="meta">Sessions follow a kept preference from their next turn.</p>
      <span class="button-row">
        <Button disabled={busy || text.trim() === ""} onClick={answer(action, "all")}>
          Keep for all projects
        </Button>
        <Button disabled={busy || text.trim() === ""} onClick={answer(action, "project")}>
          Keep for this project
        </Button>
        <Button variant="quiet" disabled={busy} onClick={answer(leaving, null)}>
          Do not keep
        </Button>
      </span>
      <Failure of={action} />
      <Failure of={leaving} />
    </form>
  );
  if (pinned)
    return (
      <details class="roadmap-card roadmap-pinned name-card" data-tone="start">
        <summary>
          <span class="label">Working preference</span>{" "}
          <span class="meta">Suggested: {offered.text}</span>
        </summary>
        {body}
      </details>
    );
  return (
    <section class="roadmap-card name-card" data-tone="start">
      <h2 class="label">Working preference</h2>
      <p class="meta">The session suggests this preference. Change the wording if you like.</p>
      {body}
    </section>
  );
}
