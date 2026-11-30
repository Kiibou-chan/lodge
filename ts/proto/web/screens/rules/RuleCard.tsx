import { useEffect, useRef } from "preact/hooks";
import type { Rule } from "../../api/writing.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { useAction } from "../../parts/useAction.ts";
import { labelOf } from "../../state/marks.ts";
import { RuleForm } from "./RuleForm.tsx";

interface Props {
  readonly rule: Rule;
  readonly projects: readonly string[];
  // Whether a finding's link led here.
  readonly marked: boolean;
  readonly onSave: (rule: Rule) => Promise<unknown>;
  readonly onRemove: (id: string) => Promise<unknown>;
}
export function RuleCard({ rule, projects, marked, onSave, onRemove }: Props) {
  const [editing, setEditing] = useRemembered("editing", false);
  const action = useAction("The rule was not changed");
  const card = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (marked) card.current?.scrollIntoView({ block: "center" });
  }, [marked]);
  if (editing)
    return (
      <li class="rule">
        <RuleForm
          rule={rule}
          projects={projects}
          action={action}
          onSave={async (changed) => {
            await onSave(changed);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
        <Failure of={action} />
      </li>
    );
  return (
    <li class={`rule${marked ? " marked" : ""}`} ref={card}>
      <div class="rule-head">
        <strong>{rule.name}</strong>
        {rule.applies && <span class="status">{rule.applies} only</span>}
        {rule.project && <span class="status">{labelOf(rule.project)} only</span>}
      </div>
      <p>{rule.rule}</p>
      {rule.avoid.length > 0 && (
        <p class="swap">
          <span class="label">Avoid</span>
          {rule.avoid.map((word) => (
            <del key={word}>{word}</del>
          ))}
          {rule.prefer.length > 0 && <span class="label">Prefer</span>}
          {rule.prefer.map((word) => (
            <ins key={word}>{word}</ins>
          ))}
        </p>
      )}
      <div class="rule-foot">
        <span class="meta">From {rule.from}</span>
        <Button variant="quiet" onClick={() => setEditing(true)}>
          Change
        </Button>
        <Button
          variant="quiet"
          disabled={action.pending}
          onClick={() => void action.run(() => onRemove(rule.id))}
        >
          Remove
        </Button>
      </div>
      <Failure of={action} />
    </li>
  );
}
