import { listProjects } from "../../api/records.ts";
import { listRules, type Rule, removeRule, saveRule } from "../../api/writing.ts";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { KINDS } from "./kinds.ts";
import { RuleCard } from "./RuleCard.tsx";
import { RuleForm } from "./RuleForm.tsx";

// The person's writing rules by kind, and a form for another. `marked` is the rule a finding
// linked to.
export function RulesScreen({ marked }: { readonly marked: string | undefined }) {
  const rules = useLoad(listRules, [], "The rules did not load");
  const projects = useLoad(listProjects, []).data ?? [];
  const adding = useAction("The rule was not added");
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
    <section class="rules">
      <div class="rules-body">
        <p class="rules-intro">
          An agent's text is checked against {count(all.length, "writing rule")} before it is
          published. This covers thread messages, entries, decisions, task texts, and status lines.
          A finding makes the agent redraft, up to twice, and a finding that still stands is shown
          under the text.
        </p>
        <Fold name="rules/add" class="level add-rule">
          <summary>Add a rule</summary>
          <Memory at={`rule/new/${scope}`}>
            <RuleForm
              key={scope}
              scope={scope}
              rule={null}
              projects={projects}
              action={adding}
              onSave={save}
            />
          </Memory>
          <Failure of={adding} />
        </Fold>
        <Failure of={rules} />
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
                  <Memory key={rule.id} at={`rule/${rule.id}`}>
                    <RuleCard
                      rule={rule}
                      projects={projects}
                      marked={rule.id === marked}
                      onSave={save}
                      onRemove={async (id) => {
                        await removeRule(id);
                        rules.reload();
                      }}
                    />
                  </Memory>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
