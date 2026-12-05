import { CODE_RULE_KINDS, type RuleInForce } from "../../../shared/codeRules.ts";
import { addCodeRule, listCodeRules, switchCodeRule } from "../../api/codeRules.ts";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { labelOf } from "../../state/marks.ts";
import { useScope } from "../../state/scope.ts";
import { CodeRuleForm } from "./CodeRuleForm.tsx";
import { CodeStyleSettings } from "./CodeStyleSettings.tsx";
import { KIND_WORDS } from "./kinds.ts";

function RuleLine({
  rule,
  scope,
  onChanged,
}: {
  readonly rule: RuleInForce;
  readonly scope: string | null;
  readonly onChanged: () => void;
}) {
  const action = useAction("The rule was not switched");
  return (
    <li class="rule code-rule" data-off={rule.on ? undefined : ""}>
      <label class="code-rule-switch">
        <input
          type="checkbox"
          checked={rule.on}
          disabled={action.pending}
          onChange={(event) => {
            const on = event.currentTarget.checked;
            void action.run(() => switchCodeRule(scope, rule.id, on).then(onChanged));
          }}
        />
        <strong>{rule.text}</strong>
      </label>
      <p class="meta">{rule.why}</p>
      <p class="meta">
        Judged {rule.when === "thing" ? "when a thing is written" : "at the end of a step"}
        {rule.project !== null && ` · ${labelOf(rule.project)} only`}
        {scope !== null && rule.switchedHere && " · switched for this project"}
      </p>
      <Failure of={action} />
    </li>
  );
}

// The rules for code by kind, each switched on or off for the open project or for all projects.
export function CodeRulesScreen() {
  const scope = useScope();
  const rules = useLoad(() => listCodeRules(scope), [scope], "The rules for code did not load");
  const all = rules.data ?? [];
  return (
    <section class="rules">
      <div class="rules-body">
        <p class="rules-intro">
          Builders keep to {count(all.filter((rule) => rule.on).length, "rule")} for code, and a
          judge reads the code against them at the end of each step.
          {scope === null
            ? " A switch here holds for every project that does not switch the rule itself."
            : ` A switch here holds for ${labelOf(scope)} alone.`}{" "}
          Where a rule goes against a record or an answer of yours, yours wins and the clash is
          shown to you.
        </p>
        <CodeStyleSettings />
        <Failure of={rules} />
        <CodeRuleForm
          scope={scope}
          onAdd={async (rule) => {
            await addCodeRule(scope, rule);
            rules.reload();
          }}
        />
        {CODE_RULE_KINDS.map((kind) => {
          const group = all.filter((rule) => rule.kind === kind);
          return (
            <section key={kind} class="rule-group">
              <h2>
                {KIND_WORDS[kind].title} <span class="count">{group.length}</span>
              </h2>
              <p class="meta">{KIND_WORDS[kind].what}</p>
              <ul class="rule-list">
                {group.map((rule) => (
                  <RuleLine key={rule.id} rule={rule} scope={scope} onChanged={rules.reload} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
