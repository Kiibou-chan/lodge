const VIEWS = [
  { id: "holds", title: "By what it holds up" },
  { id: "need", title: "By need" },
] as const;
export type WaitingView = (typeof VIEWS)[number]["id"];

interface Props {
  readonly chosen: WaitingView;
  readonly onChoose: (view: WaitingView) => void;
}
// Whether the waiting list is drawn by what each item holds up, or listed by need.
export function ViewSwitch({ chosen, onChoose }: Props) {
  return (
    <fieldset class="chips">
      <legend>Order</legend>
      {VIEWS.map((view) => (
        <button
          key={view.id}
          type="button"
          class={chosen === view.id ? "on" : undefined}
          aria-pressed={chosen === view.id}
          onClick={() => onChoose(view.id)}
        >
          {view.title}
        </button>
      ))}
    </fieldset>
  );
}
