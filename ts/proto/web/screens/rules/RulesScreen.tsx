import { useState } from "preact/hooks";
import { listProjects } from "../../api/records.ts";
import { listRules, type Rule, removeRule, saveRule } from "../../api/writing.ts";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { KINDS } from "./kinds.ts";
import { RuleCard } from "./RuleCard.tsx";
import { RuleForm } from "./RuleForm.tsx";

// The person's writing rules by kind, and a form for another. `marked` is the rule a finding
// linked to.
export function RulesScreen({ marked }: { readonly marked: string | undefined }) {
  const rules = useLoad(listRules, []);
  const projects = useLoad(listProjects, []).data ?? [];
  const adding = useAction();
  // Counts the rules added, so that the form starts empty again after each.
  const [added, setAdded] = useState(0);
  const save = async (rule: Rule) => {
    await saveRule(rule);
    rules.reload();
  };
  const scope = useScope();
  // In one project: the rules for every project and its own.
  const all = (rules.data ?? []).filter(
    (rule) => scope === null || rule.project === null || rule.project === scope,
  );
  return (
    <section class="screen rules">
      <header class="screen-head">
        <h1>Writing rules</h1>
      </header>
      <div class="rules-body">
        <p class="rules-intro">
          Every text an agent writes is checked against these {all.length} rules before it is
          published: thread messages, entries, decisions, task texts, and status lines. The agent
          redrafts what a rule finds, up to twice, and a finding that still stands is shown under
          the text.
        </p>
        <details class="level add-rule">
          <summary>Add a rule</summary>
          <RuleForm
            key={`${added}${scope}`}
            scope={scope}
            rule={null}
            projects={projects}
            action={adding}
            onSave={async (rule) => {
              await save(rule);
              setAdded((n) => n + 1);
            }}
          />
          {adding.error && <p class="error">{adding.error}</p>}
        </details>
        {rules.error && <p class="error">{rules.error}</p>}
        {KINDS.map(({ kind, title, what }) => {
          const group = all.filter((rule) => rule.kind === kind);
          return (
            <section key={kind} class="rule-group">
              <h2>
                {title} <span class="count">{group.length}</span>
              </h2>
              <p class="meta">{what}</p>
              <ul class="rule-list">
                {group.map((rule) => (
                  <RuleCard
                    key={rule.id}
                    rule={rule}
                    projects={projects}
                    marked={rule.id === marked}
                    onSave={save}
                    onRemove={async (id) => {
                      await removeRule(id);
                      rules.reload();
                    }}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
