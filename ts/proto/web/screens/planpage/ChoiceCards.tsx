import { Button } from "../../parts/Button.tsx";

// One way of a choice: its text, why it would be taken or was dropped, and whether it is the one
// taken or recommended.
export interface Choice {
  readonly text: string;
  readonly why: string;
  readonly picked: boolean;
}

interface Props {
  readonly choices: readonly Choice[];
  // The mark on the picked way, such as "The session's pick" or "Your answer".
  readonly pickedLabel: string;
  // What the press on a way not picked says, and what it does; null where no way can be taken.
  readonly take: { readonly label: string; readonly run: (text: string) => void } | null;
  readonly pending: boolean;
  // Whether the picked way can be taken too, as where the session only recommends it.
  readonly takesPicked?: boolean;
}
// The ways of a choice as cards side by side, each with why, the picked one marked, and a press
// on each other way to take it.
export function ChoiceCards({ choices, pickedLabel, take, pending, takesPicked = false }: Props) {
  return (
    <ul class="choice-cards">
      {choices.map((choice) => (
        <li key={choice.text} class="choice-card" data-picked={choice.picked ? "" : undefined}>
          {choice.picked && <p class="label">{pickedLabel}</p>}
          <p class="choice-text">{choice.text}</p>
          {choice.why !== "" && <p class="meta">{choice.why}</p>}
          {take && (takesPicked || !choice.picked) && (
            <span class="choice-take">
              <Button disabled={pending} onClick={() => take.run(choice.text)}>
                {take.label}
              </Button>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
