import type { BuildView, Clash, Waiting } from "../../../shared/build.ts";
import { keepItem, sendItem } from "../../api/buildPage.ts";
import { sendBack, stopBuilding } from "../../api/builds.ts";
import { Button } from "../../parts/Button.tsx";
import { RefChips, SayAbout, useChatRefs, withRefs } from "../../parts/chat/chatRefs.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Markdown } from "../../parts/Markdown.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";
import { BUILD_BOX, waitingAt } from "./boxPlaces.ts";
import { LookAccept } from "./LookAccept.tsx";
import { CHECK_WORDS, reportBody } from "./words.ts";

interface Props {
  readonly project: string;
  readonly view: BuildView;
  // Whether the step waits for the author's look on this build.
  readonly look: boolean;
  readonly onChanged: () => void;
  // Called once something sent from the box starts a new build of the step.
  readonly onSent: () => void;
}

// A judge's finding beside the plain check it pulls against; lodge rules on neither.
function ClashSides({ clash }: { readonly clash: Clash }) {
  const { judged, plain } = clash;
  return (
    <>
      <p class="label">Two checks pull against each other</p>
      <div class="clash-sides">
        <div class="clash-side">
          <p class="label">{CHECK_WORDS[judged.check]}</p>
          <p>{judged.text}</p>
          {judged.answer !== null && <p class="meta">The builder's answer: {judged.answer}</p>}
        </div>
        <div class="clash-side">
          <p class="label">{CHECK_WORDS[plain.check]}</p>
          <p>{plain.text}</p>
        </div>
      </div>
      <p class="meta">
        Keep it to leave the code as it is, or send it back saying which of the two gives way.
      </p>
    </>
  );
}

// One thing that waits for the author, with her two answers.
function WaitingItem({
  project,
  run,
  item,
  clash,
  onChanged,
  onSent,
}: {
  readonly project: string;
  readonly run: string;
  readonly item: Waiting;
  // The plain check the finding pulls against, where it does.
  readonly clash: Clash | undefined;
  readonly onChanged: () => void;
  readonly onSent: () => void;
}) {
  const action = useAction("Your answer was not sent");
  const done = (sent: Promise<unknown>) => sent.then(onChanged);
  return (
    <li class="build-waiting" id={waitingAt(item.id)}>
      <Memory at={`waiting/${item.id}`}>
        {item.kind === "choice" ? (
          <>
            <p class="label">A choice in your area{item.area ? `: ${item.area}` : ""}</p>
            <p>{item.text}</p>
            {item.noticed && <p>{item.noticed}</p>}
            <p class="meta">The builder's reason: {item.why}</p>
            {item.dropped.length > 0 && (
              <ul class="build-dropped">
                {item.dropped.map((each) => (
                  <li key={each.text}>
                    <span>Dropped: {each.text}</span> <span class="meta">({each.why})</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : clash ? (
          <ClashSides clash={clash} />
        ) : (
          <>
            <p class="label">
              {item.about === "clash"
                ? "A rule for code against your say"
                : CHECK_WORDS[item.check]}
            </p>
            <p>{item.text}</p>
            <p class="meta">
              {item.answer === null
                ? "The builder did not answer it."
                : `The builder's answer: ${item.answer}`}
            </p>
          </>
        )}
        <SayAbout
          about={{
            key: `waiting-${item.id}`,
            label: item.kind === "choice" ? "Choice" : "Finding",
            text: item.text,
            id: item.id,
          }}
        />
        <div class="step-acts">
          <Button
            variant="primary"
            disabled={action.pending}
            onClick={() => void action.run(() => done(keepItem(project, run, item.id)))}
          >
            Keep it
          </Button>
          <Fold name="send" class="send-back">
            <summary>Send back with a note</summary>
            <TextForm
              label="What the builder should change"
              submit="Send back"
              action={action}
              onSubmit={(text) => done(sendItem(project, run, item.id, text)).then(onSent)}
            />
          </Fold>
        </div>
        <Failure of={action} />
      </Memory>
    </li>
  );
}

// The one box at the top: what the builder is doing, or what waits for the author.
export function WaitBox({ project, view, look, onChanged, onSent }: Props) {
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
            void stopping.run(() => stopBuilding(project, view.step.id).then(onChanged))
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
        <Memory at={`asks/${view.run}`}>
          <RefChips />
          <TextForm
            label="Your answer to the builder"
            submit="Send the answer"
            action={answering}
            primary
            onSubmit={async (text) => {
              await sendBack(project, view.step.id, withRefs(refs?.refs ?? [], text));
              refs?.clear();
              onChanged();
              onSent();
            }}
          />
        </Memory>
        <Failure of={answering} />
      </section>
    );
  const waiting = view.waiting.length;
  if (waiting === 0 && !look) return null;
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
          {view.waiting.map((item) => (
            <WaitingItem
              key={item.id}
              project={project}
              run={view.run}
              item={item}
              clash={view.clashes.find((each) => each.judged.id === item.id)}
              onChanged={onChanged}
              onSent={onSent}
            />
          ))}
        </ul>
      )}
      {look && (
        <LookAccept
          project={project}
          step={view.step.id}
          below={waiting > 0}
          onChanged={onChanged}
        />
      )}
    </section>
  );
}
