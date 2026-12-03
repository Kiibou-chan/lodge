import { type Answer, respondInChat } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { GrowingField } from "../../parts/GrowingField.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { useAction } from "../../parts/useAction.ts";
import { FollowedMark } from "./FollowedMark.tsx";
import { answerOf, NO_DRAFT, POINT_DRAFTS, type PointDrafts, toggled } from "./pointDrafts.ts";
import type { Point } from "./view.ts";

interface Props {
  readonly project: string;
  readonly points: readonly Point[];
  readonly onChanged: () => void;
  // The names of the project's parts, for a point that belongs to one.
  readonly parts: ReadonlyMap<string, string>;
}
// The open points as a form: each takes the session's choices, the person's own words, or both,
// and those she answers are sent together. A point she leaves empty stays open.
export function PointsForm({ project, points, parts, onChanged }: Props) {
  const [drafts, setDrafts] = useRemembered<PointDrafts>(POINT_DRAFTS, {});
  const action = useAction("The answers were not sent and are still in the form");
  // A draft kept from before a point could take several choices is plain text.
  const draftFor = (point: Point) => {
    const kept: unknown = drafts[point.id];
    if (typeof kept === "string") return { ...NO_DRAFT, own: kept };
    return drafts[point.id] ?? NO_DRAFT;
  };
  const answers: Answer[] = points.flatMap((point) => {
    const text = answerOf(draftFor(point));
    return text === "" ? [] : [{ point: point.id, text }];
  });
  const send = () => {
    if (answers.length === 0 || action.pending) return;
    void action.run(async () => {
      await respondInChat(project, answers);
      setDrafts({});
      onChanged();
    });
  };
  // Moves to the next point once this one has its one answer by a number key.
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
          const draft = draftFor(point);
          const set = (to: typeof draft) => setDrafts({ ...drafts, [point.id]: to });
          return (
            <li key={point.id}>
              <div class="point-body">
                <p class="point-question">
                  {point.text}
                  <FollowedMark follows={point.follows} />
                  {point.discussed && <span class="tag">In discussion</span>}
                  {point.part !== null && parts.has(point.part) && (
                    <span class="tag">{parts.get(point.part)}</span>
                  )}
                </p>
                {point.means.length > 0 && (
                  <p class="meta">Under each choice: what it means for the project.</p>
                )}
                {point.choices.length > 0 && (
                  // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a legend twice.
                  <div
                    class="point-choices"
                    data-means={point.means.length > 0 || undefined}
                    role="group"
                    aria-label={`Choices for: ${point.text}`}
                    onKeyDown={(event) => {
                      const choice = point.choices[Number(event.key) - 1];
                      if (choice === undefined) return;
                      event.preventDefault();
                      set(toggled(point, draft, choice));
                      if (!point.several) next(event.currentTarget);
                    }}
                  >
                    {point.choices.map((choice, index) => (
                      <button
                        key={choice}
                        type="button"
                        aria-pressed={draft.picks.includes(choice)}
                        onClick={() => set(toggled(point, draft, choice))}
                      >
                        <kbd>{index + 1}</kbd>
                        <span class="choice-words">
                          {choice}
                          {point.means[index] !== undefined && (
                            <span class="meta">{point.means[index]}</span>
                          )}
                        </span>
                        {choice === point.recommended && <span class="meta">Recommended</span>}
                      </button>
                    ))}
                    {point.several && <span class="meta">Take any that apply</span>}
                  </div>
                )}
                {point.recommended !== null && point.why !== null && (
                  <p class="meta">
                    Why “{point.recommended}”: {point.why}
                  </p>
                )}
                <PartNotes notes={point.notes} />
                <GrowingField
                  value={draft.own}
                  placeholder={point.choices.length > 0 ? "Add your own words…" : "Answer…"}
                  label={`Answer to: ${point.text}`}
                  onInput={(own) => set({ ...draft, own })}
                />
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
