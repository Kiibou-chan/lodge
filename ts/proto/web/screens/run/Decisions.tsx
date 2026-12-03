import { useState } from "preact/hooks";
import { type Decision, type Planning, stepsOf } from "../../../shared/plans.ts";
import { overturn } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { MoreMenu } from "../takeback/MoreMenu.tsx";
import { LEVEL_WORDS } from "./words.ts";

// How many decisions the list shows before the person asks for the rest.
const FIRST = 3;

interface Props {
  readonly project: string;
  readonly planning: Planning;
  // The part or subpart whose plan the decisions are in.
  readonly of: string;
  readonly onChanged: () => void;
}
// The decisions the session noted while it planned a part, those with the most work depending on
// them first. The person overturns one here, and what depends on it is planned again.
export function Decisions({ project, planning, of, onChanged }: Props) {
  const [all, setAll] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  const action = useAction("The decision was not overturned");
  const rows = stepsOf(planning.plans);
  const standing = planning.decisions
    .filter((each) => each.of === of && !each.overturned)
    .toSorted((a, b) => b.depends.length - a.depends.length);
  if (standing.length === 0) return null;
  const shown = all ? standing : standing.slice(0, FIRST);
  const depends = (decision: Decision) => {
    const subparts = decision.depends.filter((id) => rows.get(id)?.sub).length;
    const steps = decision.depends.length - subparts;
    const named = [
      subparts > 0 && count(subparts, "subpart"),
      steps > 0 && count(steps, "step"),
    ].filter(Boolean);
    if (named.length === 0) return "Nothing depends on it yet";
    return `${named.join(" and ")} ${decision.depends.length === 1 ? "depends" : "depend"} on it`;
  };
  // What overturning a decision does, as the question before it says.
  const effect = (decision: Decision) => {
    const plan = planning.plans.find((each) => each.of === decision.of);
    const built = decision.depends.filter((id) =>
      rows.get(id)?.runs.some((run) => run.kind === "built"),
    ).length;
    const again = `plans the ${plan?.parent == null ? "part" : "subpart"} “${plan?.name ?? ""}” again`;
    return `Overturning this ${again}${built > 0 ? ` and rebuilds ${count(built, "step")}` : ""}.`;
  };
  return (
    <div class="decisions">
      {standing.length > 1 && (
        <p class="meta">Decisions with the most work depending on them come first.</p>
      )}
      <ul>
        {shown.map((decision) => (
          <li key={decision.id}>
            <p>
              <span class="tag">{LEVEL_WORDS[decision.level]}</span> {decision.text}
            </p>
            <p class="meta">{decision.why}</p>
            {decision.dropped.length > 0 && (
              <ul class="decision-dropped">
                {decision.dropped.map((way) => (
                  <li key={way.text} class="meta">
                    Not taken: {way.text} {way.why}
                  </li>
                ))}
              </ul>
            )}
            <p class="meta decision-foot">
              <span>{depends(decision)}</span>
              {asked !== decision.id && (
                <Button variant="quiet" onClick={() => setAsked(decision.id)}>
                  Overturn
                </Button>
              )}
              <MoreMenu
                project={project}
                things={[{ what: { kind: "decision", decision: decision.id }, name: "it" }]}
                onChanged={onChanged}
              />
            </p>
            {asked === decision.id && (
              <div class="decision-ask">
                <p>{effect(decision)}</p>
                <span class="button-row">
                  <Button
                    variant="primary"
                    disabled={action.pending}
                    onClick={() =>
                      void action.run(async () => {
                        await overturn(project, decision.id);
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
        ))}
      </ul>
      {!all && standing.length > FIRST && (
        <Button variant="quiet" onClick={() => setAll(true)}>
          Show {count(standing.length - FIRST, "more decision")}
        </Button>
      )}
      <Failure of={action} />
    </div>
  );
}
