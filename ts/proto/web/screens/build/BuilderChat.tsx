import { Link } from "wouter-preact";
import type { BuildView } from "../../../shared/build.ts";
import type { Run, Step } from "../../../shared/plans.ts";
import { sendBack, stopBuilding } from "../../api/builds.ts";
import { ChatField } from "../../parts/chat/ChatField.tsx";
import { RefChips, useChatRefs, withRefs } from "../../parts/chat/chatRefs.tsx";
import { Entry, Notice } from "../../parts/chat/Entry.tsx";
import { SessionDot } from "../../parts/chat/SessionDot.tsx";
import { OnPageLink } from "../../parts/OnPageLink.tsx";
import { BUILD_BOX } from "./boxPlaces.ts";
import { buildPath, reportBody } from "./words.ts";

// How the builder of the step stands, as the head of its chat column says it.
export function BuilderState({ view }: { readonly view: BuildView }) {
  if (view.outcome === "running")
    return <SessionDot state="working" words={view.doing ?? undefined} />;
  if (view.outcome === "asks") return <SessionDot state="asks" />;
  if (view.waiting.length > 0) return <SessionDot state="asks" words="Waiting for your look" />;
  return <SessionDot state="ended" words="Not running" />;
}

interface Props {
  readonly project: string;
  readonly step: Step;
  readonly view: BuildView;
  readonly answer: boolean;
  readonly sendBackAllowed: boolean;
  readonly onChanged: () => void;
}
// The chat between the author and the step's builders: what each builder asked or reported, what
// she sent back, and a box that sends the step back with a note. While the builder asks, the box at
// the top of the page takes her answer, and the chat points there.
export function BuilderChat({ project, step, view, answer, sendBackAllowed, onChanged }: Props) {
  const refs = useChatRefs();
  const running = view.outcome === "running";
  const entry = (run: Run) => {
    switch (run.kind) {
      case "started":
        return (
          <p class="entry entry-session">
            {run.id === view.run ? (
              "This build started"
            ) : (
              <Link href={buildPath(project, step.id, run.id)}>A build started</Link>
            )}
          </p>
        );
      case "back":
        return run.by === "session" ? (
          <Entry
            project={project}
            by="session"
            text={`The coordinator wrote: ${run.text}`}
            at={run.at}
          />
        ) : (
          <Entry project={project} by="person" text={run.text} at={run.at} />
        );
      case "built":
      case "asks":
      case "failed":
        return <Entry project={project} by="session" text={reportBody(run.text)} at={run.at} />;
      case "stopped":
        return <Notice text="The builder was stopped" at={run.at} />;
      case "accepted":
        return (
          <Notice
            text={
              run.by === "session"
                ? `The coordinator said the step is right${run.why ? `: ${run.why}` : ""}`
                : "You said the step is right"
            }
            at={run.at}
          />
        );
      case "reopened":
        return <Notice text="The step was opened again" at={run.at} />;
    }
  };
  return (
    <div class="chat-column builder-chat">
      <div class="chat-flow">
        {step.runs.length === 0 ? (
          <p class="meta">No builder has worked on this step yet.</p>
        ) : (
          <ol class="log">
            {step.runs.map((run) => (
              <li key={`${run.kind}/${run.at}`}>{entry(run)}</li>
            ))}
          </ol>
        )}
      </div>
      {answer && (
        <p class="chat-in-box meta">
          <OnPageLink to={BUILD_BOX}>
            The builder's question waits for your answer at the top of the page
          </OnPageLink>
        </p>
      )}
      {sendBackAllowed && (
        <ChatField
          placeholder="Send the step back with a note…"
          quiet
          working={running}
          above={<RefChips />}
          onSend={async (text) => {
            await sendBack(project, step.id, withRefs(refs?.refs ?? [], text), view.run);
            refs?.clear();
            onChanged();
          }}
          onStop={async () => {
            await stopBuilding(project, step.id, view.run);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
