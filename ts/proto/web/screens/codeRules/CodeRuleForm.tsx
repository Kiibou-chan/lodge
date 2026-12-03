import { useState } from "preact/hooks";
import { CODE_RULE_KINDS, type CodeRuleKind } from "../../../shared/codeRules.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { useAction } from "../../parts/useAction.ts";
import { labelOf } from "../../state/marks.ts";
import { KIND_WORDS } from "./kinds.ts";

interface Props {
  readonly scope: string | null;
  readonly onAdd: (rule: { text: string; why: string; kind: CodeRuleKind }) => Promise<unknown>;
}

// A rule of the open project's own, or of all projects.
export function CodeRuleForm({ scope, onAdd }: Props) {
  const [text, setText] = useState("");
  const [why, setWhy] = useState("");
  const [kind, setKind] = useState<CodeRuleKind>("code");
  const action = useAction("The rule was not added");
  return (
    <Fold name="code-rules/add" class="level add-rule">
      <summary>
        {scope === null ? "Add a rule for all projects" : `Add a rule for ${labelOf(scope)}`}
      </summary>
      <form
        class="text-form"
        onSubmit={(event) => {
          event.preventDefault();
          void action.run(async () => {
            await onAdd({ text, why, kind });
            setText("");
            setWhy("");
          });
        }}
      >
        <label>
          <span class="label">The rule, in one sentence</span>
          <textarea rows={2} value={text} onInput={(event) => setText(event.currentTarget.value)} />
        </label>
        <label>
          <span class="label">Why it holds</span>
          <textarea rows={2} value={why} onInput={(event) => setWhy(event.currentTarget.value)} />
        </label>
        <label>
          <span class="label">What it is about</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.currentTarget.value as CodeRuleKind)}
          >
            {CODE_RULE_KINDS.map((each) => (
              <option key={each} value={each}>
                {KIND_WORDS[each].title}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="submit"
          variant="primary"
          disabled={action.pending || text.trim() === "" || why.trim() === ""}
        >
          Add the rule
        </Button>
      </form>
      <Failure of={action} />
    </Fold>
  );
}
