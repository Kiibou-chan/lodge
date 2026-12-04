import type { Clash, Waiting } from "../../../shared/build.ts";
import { keepItems, sendItems } from "../../api/buildPage.ts";
import { Button } from "../../parts/Button.tsx";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";
import { waitingAt } from "./boxPlaces.ts";
import { CHECK_WORDS } from "./words.ts";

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
export function WaitingItem({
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
            onClick={() => void action.run(() => done(keepItems(project, run, [item.id])))}
          >
            Keep it
          </Button>
          <Fold name="send" class="send-back">
            <summary>Send back with a note</summary>
            <TextForm
              label="What the builder should change"
              submit="Send back"
              action={action}
              onSubmit={(text) => done(sendItems(project, run, [item.id], text)).then(onSent)}
            />
          </Fold>
        </div>
        <Failure of={action} />
      </Memory>
    </li>
  );
}
