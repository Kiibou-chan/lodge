import { useState } from "preact/hooks";
import type { Planning } from "../../../shared/plans.ts";
import { overturn, sayInChat } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { overturnWords } from "../run/decisionWords.ts";
import { ChoiceCards } from "./ChoiceCards.tsx";
import type { DecidedCard } from "./decided.ts";
import { overturnChoice } from "./overturnChoice.ts";

const BY_WORDS: Readonly<Record<DecidedCard["by"], string>> = {
  author: "Decided by you",
  session: "Decided by the session",
  settled: "Settled by the session without your answer",
};
// What she says in the plan's chat when she takes another way of a point the session settled.
const takeWords = (card: DecidedCard, text: string) =>
  `About “${card.question ?? ""}”, which you settled: take “${text}” instead of “${card.taken.text}”.`;

const touchWords = (rows: DecidedCard["touches"]) =>
  rows === null
    ? "Touches every step"
    : rows.length === 0
      ? "Touches no step"
      : `Touches ${rows.length === 1 ? "row" : "rows"} ${listed(rows.map(String))}`;

interface Props {
  readonly project: string;
  // The plan whose chat a message about a card goes to.
  readonly thread: string;
  readonly planning: Planning;
  readonly cards: readonly DecidedCard[];
  readonly onChanged: () => void;
}
// What was decided in a plan as cards: the way taken beside the ways dropped with why, who
// decided, what it touches, and for the session's decisions "Overturn".
export function DecisionCards({ project, thread, planning, cards, onChanged }: Props) {
  const [asked, setAsked] = useState<ReturnType<typeof overturnChoice> | null>(null);
  const action = useAction("The decision was not overturned");
  const standing = new Map(planning.decisions.map((each) => [each.id, each]));
  return (
    <>
      <ul class="decision-cards">
        {cards.map((card) => {
          const decision = card.decision === null ? undefined : standing.get(card.decision);
          return (
            <li key={card.id} class="decision-card" data-by={card.by} id={`decided-${card.id}`}>
              {card.question !== null && <p class="decision-question">{card.question}</p>}
              <ChoiceCards
                choices={[
                  { ...card.taken, picked: true },
                  ...card.dropped.map((way) => ({ ...way, picked: false })),
                ]}
                pickedLabel={card.by === "author" ? "Your answer" : "Taken by the session"}
                pending={action.pending}
                take={
                  decision
                    ? {
                        label: "Take this instead",
                        run: (text) => setAsked(overturnChoice(card.id, text)),
                      }
                    : card.by === "settled"
                      ? {
                          label: "Take this instead",
                          run: (text) =>
                            void action.run(async () => {
                              await sayInChat(project, takeWords(card, text), thread);
                              onChanged();
                            }),
                        }
                      : null
                }
              />
              {card.dropped.length === 0 && <p class="meta">No other way was noted.</p>}
              <p class="meta decision-foot">
                <span>{BY_WORDS[card.by]}</span>
                {card.level !== null && <span class="tag">{card.level}</span>}
                {card.by === "session" && <span>{touchWords(card.touches)}</span>}
                {decision && asked?.card !== card.id && (
                  <Button variant="quiet" onClick={() => setAsked(overturnChoice(card.id))}>
                    Overturn
                  </Button>
                )}
                <SayAbout
                  about={{
                    key: `decided-${card.id}`,
                    label:
                      card.by === "session"
                        ? "Decision"
                        : card.by === "author"
                          ? "Your answer"
                          : "Settled point",
                    text: card.taken.text,
                    id: card.id,
                  }}
                />
              </p>
              {decision && asked?.card === card.id && (
                <div class="decision-ask">
                  <p>{overturnWords(planning, decision)}</p>
                  {asked.alternative !== undefined && <p>Take “{asked.alternative}” instead.</p>}
                  <span class="button-row">
                    <Button
                      variant="primary"
                      disabled={action.pending}
                      onClick={() =>
                        void action.run(async () => {
                          await overturn(project, decision.id, asked.alternative);
                          setAsked(null);
                          onChanged();
                        })
                      }
                    >
                      Overturn and plan again
                    </Button>
                    <Button disabled={action.pending} onClick={() => setAsked(null)}>
                      Keep it
                    </Button>
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Failure of={action} />
    </>
  );
}
