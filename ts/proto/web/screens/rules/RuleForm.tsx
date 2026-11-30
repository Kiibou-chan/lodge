import type { Rule, RuleKind } from "../../api/writing.ts";
import { Button } from "../../parts/Button.tsx";
import { useForget, useRemembered } from "../../parts/Memory.tsx";
import type { Action } from "../../parts/useAction.ts";
import { labelOf } from "../../state/marks.ts";
import { KINDS } from "./kinds.ts";

const words = (text: string) =>
  text
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);
const ALL = "";

interface Props {
  // The rule being changed, or null for a new one.
  readonly rule: Rule | null;
  // The project a new rule starts in; absent or null for all projects.
  readonly scope?: string | null;
  readonly projects: readonly string[];
  readonly action: Action;
  readonly onSave: (rule: Rule) => Promise<unknown>;
  readonly onCancel?: () => void;
}
export function RuleForm({ rule, scope, projects, action, onSave, onCancel }: Props) {
  const [name, setName] = useRemembered("name", rule?.name ?? "");
  const [kind, setKind] = useRemembered<RuleKind>("kind", rule?.kind ?? "word");
  const [text, setText] = useRemembered("rule", rule?.rule ?? "");
  const [avoid, setAvoid] = useRemembered("avoid", rule?.avoid.join(", ") ?? "");
  const [prefer, setPrefer] = useRemembered("prefer", rule?.prefer.join(", ") ?? "");
  const [project, setProject] = useRemembered(
    "project",
    rule ? (rule.project ?? ALL) : (scope ?? ALL),
  );
  // The form starts from the rule again once it is saved or given up.
  const forget = useForget();
  const ready = name.trim() !== "" && text.trim() !== "";
  const save = () =>
    action.run(async () => {
      await onSave({
        id: rule?.id ?? "",
        from: rule?.from ?? "you, on this page",
        applies: rule?.applies ?? null,
        name: name.trim(),
        kind,
        rule: text.trim(),
        avoid: words(avoid),
        prefer: words(prefer),
        project: project === ALL ? null : project,
      });
      forget();
    });
  return (
    <form
      class="rule-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) void save();
      }}
    >
      <label>
        <span class="label">Name</span>
        <input value={name} onInput={(event) => setName(event.currentTarget.value)} />
      </label>
      <label>
        <span class="label">Kind</span>
        <select value={kind} onChange={(event) => setKind(event.currentTarget.value as RuleKind)}>
          {KINDS.map((each) => (
            <option key={each.kind} value={each.kind}>
              {each.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span class="label">Applies in</span>
        <select value={project} onChange={(event) => setProject(event.currentTarget.value)}>
          <option value={ALL}>All projects</option>
          {projects.map((each) => (
            <option key={each} value={each}>
              {labelOf(each)}
            </option>
          ))}
        </select>
      </label>
      <label class="wide">
        <span class="label">Rule, in a sentence</span>
        <textarea rows={2} value={text} onInput={(event) => setText(event.currentTarget.value)} />
      </label>
      <label>
        <span class="label">Words to avoid, separated by commas</span>
        <input value={avoid} onInput={(event) => setAvoid(event.currentTarget.value)} />
      </label>
      <label>
        <span class="label">Words to prefer</span>
        <input value={prefer} onInput={(event) => setPrefer(event.currentTarget.value)} />
      </label>
      <div class="button-row wide">
        <Button type="submit" variant="primary" disabled={!ready || action.pending}>
          {rule ? "Save the rule" : "Add the rule"}
        </Button>
        {onCancel && (
          <Button
            variant="quiet"
            onClick={() => {
              forget();
              onCancel();
            }}
          >
            {rule ? "Keep the rule as it is" : "Discard"}
          </Button>
        )}
      </div>
    </form>
  );
}
