import { useState } from "preact/hooks";
import { dismissName } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { renameTo } from "../../parts/renameTo.ts";
import { useAction } from "../../parts/useAction.ts";
import { labelOf } from "../../state/marks.ts";
import type { ChatView } from "./view.ts";

interface Props {
  readonly chat: ChatView;
  readonly onChanged: () => void;
  // Drawn pinned over the message field, where the window is too narrow for the side: folded to
  // one line until it is opened.
  readonly pinned?: boolean;
}
// A name the session suggests for the project, beside the chat: a field that holds it, which
// she changes to her own, takes, or sets aside. Nothing where no suggestion waits.
export function NameCard({ chat, onChanged, pinned = false }: Props) {
  const { suggested, project } = chat;
  if (!suggested) return null;
  const working = chat.state === "working";
  // A later suggestion starts the field anew.
  return <Suggestion key={suggested.id} {...{ project, suggested, onChanged, pinned, working }} />;
}

interface SuggestionProps {
  readonly project: string;
  readonly suggested: NonNullable<ChatView["suggested"]>;
  readonly onChanged: () => void;
  readonly pinned: boolean;
  // Whether a turn of the session runs, in which the project cannot be renamed.
  readonly working: boolean;
}
function Suggestion({ project, suggested, onChanged, pinned, working }: SuggestionProps) {
  const action = useAction("The project was not renamed");
  const keeping = useAction("The suggestion was not set aside");
  const current = labelOf(project);
  const [name, setName] = useState(suggested.name);
  const wanted = name.trim();
  const body = (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void action.run(() => renameTo(project, wanted));
      }}
    >
      <input
        type="text"
        value={name}
        aria-label="Project name"
        onInput={(event) => setName(event.currentTarget.value)}
      />
      {suggested.text !== "" && <p>{suggested.text}</p>}
      <p class="meta">
        {working
          ? "Rename after the session’s turn has finished."
          : "The address changes too; the old address keeps working."}
      </p>
      <span class="button-row">
        <Button
          variant="primary"
          type="submit"
          disabled={working || action.pending || wanted === "" || wanted === current}
        >
          Rename
        </Button>
        <Button
          disabled={action.pending || keeping.pending}
          onClick={() =>
            void keeping.run(async () => {
              await dismissName(project, suggested.id);
              onChanged();
            })
          }
        >
          Keep “{current}”
        </Button>
      </span>
      <Failure of={action} />
      <Failure of={keeping} />
    </form>
  );
  if (pinned)
    return (
      <details class="roadmap-card roadmap-pinned name-card" data-tone="start">
        <summary>
          <span class="label">Project name</span>{" "}
          <span class="meta">Suggested: {suggested.name}</span>
        </summary>
        {body}
      </details>
    );
  return (
    <section class="roadmap-card name-card" data-tone="start">
      <h2 class="label">Project name</h2>
      <p class="meta">Suggested by the session; type a different name to replace it.</p>
      {body}
    </section>
  );
}
