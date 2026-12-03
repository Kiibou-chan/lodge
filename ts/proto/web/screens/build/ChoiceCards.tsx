import type { BuildView } from "../../../shared/build.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";

// The builder's choices as cards: the way it took beside the ways it dropped with why, its area,
// and whether it waits for the author.
export function ChoiceCards({ view }: { readonly view: BuildView }) {
  if (view.choices.length === 0)
    return <p class="meta">The builder noted no choice the author might have made differently.</p>;
  const waiting = new Map(
    view.waiting.flatMap((item) => (item.kind === "choice" ? [[item.id, item] as const] : [])),
  );
  return (
    <ul class="decision-cards choice-cards">
      {view.choices.map((choice) => {
        const waits = waiting.get(choice.id);
        return (
          <li key={choice.id} class="decision-card" data-waits={waits ? "" : undefined}>
            {(choice.area || waits) && (
              <p class="decision-question">
                {choice.area && <span class="tag">{choice.area}</span>}
                {waits && (
                  <span class="step-chip" data-tone="question">
                    Waits for you
                  </span>
                )}
              </p>
            )}
            <div class="decision-ways">
              <div class="decision-taken">
                <p class="label">Taken</p>
                <p class="decision-way">{choice.text}</p>
                <p class="meta">{choice.why}</p>
              </div>
              <div class="decision-dropped-ways">
                <p class="label">Dropped</p>
                {choice.dropped.length === 0 ? (
                  <p class="meta">No other way was noted.</p>
                ) : (
                  <ul>
                    {choice.dropped.map((way) => (
                      <li key={way.text}>
                        <p>{way.text}</p>
                        <p class="meta">{way.why}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            {waits?.noticed && <p class="meta">What you would notice: {waits.noticed}</p>}
            <p class="meta decision-foot">
              <SayAbout
                about={{
                  key: `choice-${choice.id}`,
                  label: "Choice",
                  text: choice.text,
                  id: choice.id,
                }}
              />
            </p>
          </li>
        );
      })}
    </ul>
  );
}
