import { Button } from "../../parts/Button.tsx";
import { SPANS, type SpanId } from "./window.ts";

interface Props {
  readonly span: SpanId;
  readonly onSpan: (span: SpanId) => void;
  // Whether the window follows now.
  readonly live: boolean;
  // Moves the window by half its span: -1 earlier, 1 later.
  readonly onMove: (by: number) => void;
  readonly onNow: () => void;
  readonly hidden: boolean;
  readonly onHidden: (hidden: boolean) => void;
  // How many idle lanes are hidden now.
  readonly hiddenCount: number;
}

// How much time the lanes show and where, and whether idle lanes show.
export function WindowTools(props: Props) {
  const { span, onSpan, live, onMove, onNow, hidden, onHidden, hiddenCount } = props;
  return (
    <div class="lane-tools">
      <fieldset class="chips">
        <legend>Show</legend>
        {SPANS.map((each) => (
          <button
            key={each.id}
            type="button"
            class={span === each.id ? "on" : undefined}
            aria-pressed={span === each.id}
            onClick={() => onSpan(each.id)}
          >
            {each.title}
          </button>
        ))}
      </fieldset>
      <div class="lane-move">
        <Button onClick={() => onMove(-1)}>Earlier</Button>
        <Button disabled={live} onClick={() => onMove(1)}>
          Later
        </Button>
        <Button variant={live ? "plain" : "primary"} disabled={live} onClick={onNow}>
          Back to now
        </Button>
      </div>
      <label class="lane-hide">
        <input
          type="checkbox"
          checked={hidden}
          onChange={(event) => onHidden(event.currentTarget.checked)}
        />{" "}
        Hide idle lanes{hidden && hiddenCount > 0 ? ` (${hiddenCount} hidden)` : ""}
      </label>
    </div>
  );
}
