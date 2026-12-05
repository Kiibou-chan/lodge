import type { LucideIcon } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { OnPageLink } from "../../parts/OnPageLink.tsx";
import { useAction } from "../../parts/useAction.ts";
import type { Proposed } from "../chat/view.ts";
import { useInWaitBox } from "./inWaitBox.ts";
import { MUST_WORDS, TURN_RUNS } from "./words.ts";

const ENDED = {
  declined: "Not accepted",
  withdrawn: "Replaced by a newer proposal",
} as const;

interface Props {
  readonly project: string;
  readonly item: Proposed;
  readonly icon: LucideIcon;
  // What the card says under its title while it waits.
  readonly lead: string;
  // What is proposed, shown while it waits and folded once it has a go.
  readonly children: ComponentChildren;
  // What the person presses to give the go, and what stands under the buttons.
  readonly accept: string;
  readonly hint: string;
  // Why she cannot give the go yet; null where she can.
  readonly held: string | null;
  readonly decline?: string;
  // Where the proposal stands in full beside the chat as well: the card is then its title, its
  // size, and its go, and what is proposed opens under `open`.
  readonly folded?: { readonly open: string; readonly size: string };
  readonly onChanged: () => void;
}
// A contract, a plan, or a shape of the code where the session proposed it. While it waits for the
// person it is a card with her go, or, where the box at the top of the page carries the go, a card
// that points there. Once it has a go it is one line that says whose go it was, and
// unfolds to what was accepted.
export function GateLine(props: Props) {
  const { project, item, icon: Icon, lead, children, accept, hint, held, decline, folded } = props;
  const action = useAction("Your answer was not saved");
  const box = useInWaitBox(item.id);
  const answer = (yes: boolean) =>
    action.run(async () => {
      await answerProposal(project, item.id, yes);
      props.onChanged();
    });
  if (item.state === "declined" || item.state === "withdrawn")
    return (
      <p class="action-line" id={item.id}>
        <Icon size={14} aria-hidden="true" />
        <span>
          {item.title} <span class="meta">· {ENDED[item.state]}</span>
        </span>
      </p>
    );
  if (item.state === "done")
    return (
      <Memory at={`gate/${item.id}`}>
        <Fold name="accepted" class="gate-done" id={item.id}>
          <summary class="action-line">
            <Icon size={14} aria-hidden="true" />
            <span>
              {item.title}{" "}
              <span class="meta">
                · {item.by === "session" ? "Decided by the session" : "Accepted by you"}
              </span>
            </span>
          </summary>
          <div class="gate-body">{children}</div>
        </Fold>
      </Memory>
    );
  const blocked = item.running ? TURN_RUNS : held;
  const body = (
    <>
      <p class="meta">{lead}</p>
      {item.text !== "" && <p>{item.text}</p>}
      {children}
    </>
  );
  return (
    <div class="action-line gate-line" id={item.id} data-tone="start">
      <Icon size={14} aria-hidden="true" />
      <div class="action-text">
        {item.must && <span class="label gate-must">{MUST_WORDS[item.must]}</span>}
        {folded ? (
          <>
            <p>
              <strong>{item.title}</strong>{" "}
              <span class="meta">· Waiting for your answer · {folded.size}</span>
            </p>
            <Memory at={`gate/${item.id}`}>
              <Fold name="proposed" class="gate-fold">
                <summary>{folded.open}</summary>
                <div class="gate-body">
                  {body}
                  {blocked === null && <p class="meta">{hint}</p>}
                </div>
              </Fold>
            </Memory>
            {blocked !== null && <p class="meta">{blocked}</p>}
          </>
        ) : (
          <>
            <strong>{item.title}</strong>
            {body}
            <p class="meta">{blocked ?? hint}</p>
          </>
        )}
        {box && (
          <OnPageLink to={box} class="gate-in-box">
            Answer at the top of the page
          </OnPageLink>
        )}
      </div>
      {!box && blocked === null && (
        <span class="button-row">
          <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
            {accept}
          </Button>
          {decline && (
            <Button disabled={action.pending} onClick={() => void answer(false)}>
              {decline}
            </Button>
          )}
        </span>
      )}
      <Failure of={action} />
    </div>
  );
}
