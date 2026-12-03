import type { BuildView, Found } from "../../../shared/build.ts";
import type { CodeRuleKind } from "../../../shared/codeRules.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { count } from "../../parts/count.ts";

const KIND_WORDS: Readonly<Record<CodeRuleKind, string>> = {
  architecture: "Architecture",
  workflow: "Workflow",
  code: "How code is written",
};

// The rules for code in force for the build, each with the findings that cite it; the cited ones
// first.
export function RulesInUse({ view }: { readonly view: BuildView }) {
  if (view.rules.length === 0)
    return <p class="meta">No rule for code is in force for this project.</p>;
  const cites = new Map<string, Found[]>();
  for (const stretch of view.stretches)
    if (stretch.kind === "checkpoint")
      for (const check of stretch.checks)
        for (const found of check.found)
          if (found.rule !== undefined && !cites.get(found.rule)?.some((f) => f.id === found.id))
            cites.set(found.rule, [...(cites.get(found.rule) ?? []), found]);
  const rules = [...view.rules].sort(
    (a, b) => (cites.get(b.id)?.length ?? 0) - (cites.get(a.id)?.length ?? 0),
  );
  return (
    <>
      <p class="meta">
        {count(view.rules.length, "rule")} in force now, {cites.size} cited by a finding of this
        build.
      </p>
      <ul class="rule-cards">
        {rules.map((rule) => {
          const cited = cites.get(rule.id) ?? [];
          return (
            <li key={rule.id} class="rule-card" data-cited={cited.length > 0 || undefined}>
              <p class="meta">
                <span class="tag">{KIND_WORDS[rule.kind]}</span>{" "}
                {rule.when === "thing" ? "Judged at each thing" : "Judged at the step's end"}
                {rule.project !== null && " · this project's own"}
              </p>
              <p>{rule.text}</p>
              {cited.length > 0 && (
                <ul class="rule-cites">
                  {cited.map((found) => (
                    <li key={found.id}>{found.text}</li>
                  ))}
                </ul>
              )}
              <SayAbout
                about={{ key: `rule-${rule.id}`, label: "Rule for code", text: rule.text }}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
