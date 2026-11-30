import { useState } from "preact/hooks";
import { type Answer, respondInChat } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { useAction } from "../../parts/useAction.ts";
import type { Point } from "./view.ts";

// What the person has written for each open point and not sent yet, by point.
export type PointDrafts = Readonly<Record<string, string>>;
export const POINT_DRAFTS = "draft/points";

interface Props {
  readonly project: string;
  readonly points: readonly Point[];
  readonly onChanged: () => void;
}
// The open points as a form: each takes one of the session's choices or the person's own words,
// and those she answers are sent together. A point she leaves empty stays open.
export function PointsForm({ project, points, onChanged }: Props) {
  const [drafts, setDrafts] = useRemembered<PointDrafts>(POINT_DRAFTS, {});
  // The points with choices whose field for her own words is open.
  const [others, setOthers] = useState<readonly string[]>([]);
  const action = useAction("The answers were not sent and are still in the form");
  const answers: Answer[] = points.flatMap((point) => {
    const text = drafts[point.id]?.trim() ?? "";
    return text === "" ? [] : [{ point: point.id, text }];
  });
  const set = (point: string, text: string) => setDrafts({ ...drafts, [point]: text });
  const send = () => {
    if (answers.length === 0 || action.pending) return;
    void action.run(async () => {
      await respondInChat(project, answers);
      setDrafts({});
      onChanged();
    });
  };
  // Moves to the next point once this one has its answer by a number key.
  const next = (from: HTMLElement) =>
    from.closest("li")?.nextElementSibling?.querySelector<HTMLElement>("button, input")?.focus();
  return (
    <form
      class="points-form"
      aria-labelledby="points-form-title"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <h2 class="label" id="points-form-title">
        Open points
      </h2>
      <ol>
        {points.map((point) => {
          const draft = drafts[point.id] ?? "";
          const own = point.choices.includes(draft) ? "" : draft;
          const chosen = point.choices.length > 0;
          const writes = !chosen || own !== "" || others.includes(point.id);
          return (
            <li key={point.id}>
              <div class="point-body">
                <p class="point-question">{point.text}</p>
                {chosen && (
                  // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a legend twice.
                  <div
                    class="point-choices"
                    role="group"
                    aria-label={`Choices for: ${point.text}`}
                    onKeyDown={(event) => {
                      const choice = point.choices[Number(event.key) - 1];
                      if (choice === undefined) return;
                      event.preventDefault();
                      set(point.id, choice);
                      next(event.currentTarget);
                    }}
                  >
                    {point.choices.map((choice, index) => (
                      <button
                        key={choice}
                        type="button"
                        aria-pressed={draft === choice}
                        onClick={() => set(point.id, draft === choice ? "" : choice)}
                      >
                        <kbd>{index + 1}</kbd>
                        {choice}
                        {choice === point.recommended && <span class="meta">Recommended</span>}
                      </button>
                    ))}
                    {!writes && (
                      <button
                        type="button"
                        class="point-other"
                        onClick={() => setOthers([...others, point.id])}
                      >
                        Another answer
                      </button>
                    )}
                  </div>
                )}
                {writes && (
                  <input
                    type="text"
                    // biome-ignore lint/a11y/noAutofocus: the field opens because she asked for it.
                    autoFocus={chosen && own === ""}
                    value={own}
                    placeholder={chosen ? "Another answer…" : "Answer…"}
                    aria-label={`Answer to: ${point.text}`}
                    onInput={(event) => set(point.id, event.currentTarget.value)}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <div class="button-row">
        <Button variant="primary" type="submit" disabled={answers.length === 0 || action.pending}>
          {answers.length === 0 ? "Send answers" : `Send ${count(answers.length, "answer")}`}
        </Button>
        <span class="meta">A point without an answer stays open.</span>
      </div>
      <Failure of={action} />
    </form>
  );
}
