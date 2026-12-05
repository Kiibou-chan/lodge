import type { BuildView } from "../../../shared/build.ts";
import { sendBack, stopBuilding } from "../../api/builds.ts";
import { Button } from "../../parts/Button.tsx";
import { RefChips, useChatRefs, withRefs } from "../../parts/chat/chatRefs.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Markdown } from "../../parts/Markdown.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";
import { BUILD_BOX } from "./boxPlaces.ts";
import { LookAccept } from "./LookAccept.tsx";
import { WaitGroup } from "./WaitGroup.tsx";
import { WaitingItem } from "./WaitingItem.tsx";
import { waitGroups } from "./waitGroups.ts";
import { reportBody } from "./words.ts";

interface Props {
  readonly project: string;
  readonly view: BuildView;
  readonly answer: boolean;
  readonly accept: boolean;
  readonly onChanged: () => void;
  // Called once something sent from the box starts a new build of the step.
  readonly onSent: () => void;
}

// The one box at the top: what the builder is doing, or what waits for the author.
export function WaitBox({ project, view, answer, accept, onChanged, onSent }: Props) {
  const stopping = useAction("The builder was not stopped");
  const answering = useAction("Your answer was not sent");
  const refs = useChatRefs();
  if (view.outcome === "running")
    return (
      <section class="build-box" id={BUILD_BOX} data-tone="go">
        <p class="step-running">{view.doing ?? "Starting"}</p>
        <Button
          disabled={stopping.pending}
          onClick={() =>
            void stopping.run(() => stopBuilding(project, view.step.id, view.run).then(onChanged))
          }
        >
          Stop the builder
        </Button>
        <Failure of={stopping} />
      </section>
    );
  if (view.outcome === "asks")
    return (
      <section class="build-box" id={BUILD_BOX} data-tone="question">
        <h2>The builder asks you</h2>
        <Markdown text={reportBody(view.report ?? "")} />
        {answer && (
          <Memory at={`asks/${view.run}`}>
            <RefChips />
            <TextForm
              label="Your answer to the builder"
              submit="Send the answer"
              action={answering}
              primary
              onSubmit={async (text) => {
                await sendBack(project, view.step.id, withRefs(refs?.refs ?? [], text), view.run);
                refs?.clear();
                onChanged();
                onSent();
              }}
            />
            <Failure of={answering} />
          </Memory>
        )}
      </section>
    );
  const waiting = view.waiting.length;
  if (waiting === 0 && !accept) return null;
  return (
    <section class="build-box" id={BUILD_BOX} data-tone="question">
      <h2>
        {waiting === 0
          ? "The step waits for your look"
          : waiting === 1
            ? "1 thing waits for you"
            : `${waiting} things wait for you`}
      </h2>
      {waiting > 0 && (
        <ul>
          {waitGroups(view.waiting, view.clashes).map((waits) =>
            waits.kind === "group" ? (
              <WaitGroup
                key={waits.check}
                project={project}
                run={view.run}
                check={waits.check}
                items={waits.items}
                onChanged={onChanged}
                onSent={onSent}
              />
            ) : (
              <WaitingItem
                key={waits.item.id}
                project={project}
                run={view.run}
                item={waits.item}
                clash={view.clashes.find((each) => each.judged.id === waits.item.id)}
                onChanged={onChanged}
                onSent={onSent}
              />
            ),
          )}
        </ul>
      )}
      {accept && (
        <LookAccept project={project} step={view.step.id} run={view.run} onChanged={onChanged} />
      )}
    </section>
  );
}
