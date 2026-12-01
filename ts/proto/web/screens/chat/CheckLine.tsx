import { ListChecks, MessageCircleQuestion } from "lucide-preact";
import { checkAgain } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { checkedSummary, RoadmapChecks } from "../../parts/check/RoadmapChecks.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import type { RoadmapChecked, Unanswered } from "./view.ts";

interface Props {
  readonly project: string;
  readonly item: RoadmapChecked;
  readonly onChanged: () => void;
}
// The checks of a roadmap around its proposal, as one line that unfolds to what each found. A
// check that failed can be run again while the proposal waits.
export function RoadmapCheckedLine({ project, item, onChanged }: Props) {
  const action = useAction("The roadmap was not checked");
  const { runs } = item;
  const failed = runs.at(-1)?.outcome === "failed";
  const plain = runs.length === 1 && runs[0]?.outcome === "clean";
  const head = (
    <>
      <ListChecks size={14} aria-hidden="true" />
      <span>
        Roadmap check <span class="meta">· {checkedSummary(runs)}</span>
      </span>
    </>
  );
  return (
    <div class="check-line" id={item.id} data-tone={failed ? "question" : undefined}>
      {plain ? (
        <p class="check-head">{head}</p>
      ) : (
        <details>
          <summary class="check-head">{head}</summary>
          <RoadmapChecks runs={runs} />
        </details>
      )}
      {failed && item.waits && (
        <Button
          disabled={action.pending}
          onClick={() =>
            void action.run(async () => {
              await checkAgain(project, "roadmap", item.proposal);
              onChanged();
            })
          }
        >
          {action.pending ? "Checking…" : "Check again"}
        </Button>
      )}
      <Failure of={action} />
    </div>
  );
}

// The questions of the person that the session's turn left without an answer.
export function UnansweredLine({ item }: { readonly item: Unanswered }) {
  return (
    <div class="check-line" id={item.id} data-tone="question">
      <p class="check-head">
        <MessageCircleQuestion size={14} aria-hidden="true" />
        <span>Not answered</span>
      </p>
      <div class="check-runs">
        {item.questions.map((question) => (
          <p key={question}>“{question}”</p>
        ))}
      </div>
    </div>
  );
}
