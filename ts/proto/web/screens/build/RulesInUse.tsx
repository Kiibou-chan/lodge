import type { BuildView, Found } from "../../../shared/build.ts";
import type { CodeRule, CodeRuleKind } from "../../../shared/codeRules.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { count } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";

const KIND_WORDS: Readonly<Record<CodeRuleKind, string>> = {
  architecture: "Architecture",
  workflow: "Workflow",
  code: "How code is written",
};

const sayAbout = (rule: CodeRule) => (
  <SayAbout about={{ key: `rule-${rule.id}`, label: "Rule for code", text: rule.text }} />
);

// The rules a finding of this build cites, by the findings that cite them.
function citesOf(view: BuildView): ReadonlyMap<string, readonly Found[]> {
  const cites = new Map<string, Found[]>();
  for (const stretch of view.stretches)
    if (stretch.kind === "checkpoint")
      for (const check of stretch.checks)
        for (const found of check.found)
          if (found.rule !== undefined && !cites.get(found.rule)?.some((f) => f.id === found.id))
            cites.set(found.rule, [...(cites.get(found.rule) ?? []), found]);
  return cites;
}

// The rules for code in force for the build: the ones a finding cites as cards with their
// findings, the rest folded to one line, a line each.
export function RulesInUse({ view }: { readonly view: BuildView }) {
  if (view.rules.length === 0)
    return <p class="meta">No rule for code is in force for this project.</p>;
  const cites = citesOf(view);
  const cited = view.rules.filter((rule) => cites.has(rule.id));
  const rest = view.rules.filter((rule) => !cites.has(rule.id));
  return (
    <>
      {cited.length > 0 && (
        <ul class="rule-cards">
          {cited.map((rule) => (
            <li key={rule.id} class="rule-card">
              <p class="meta">
                <span class="tag">{KIND_WORDS[rule.kind]}</span>{" "}
                {rule.when === "thing" ? "Judged at each thing" : "Judged at the step's end"}
                {rule.project !== null && " · this project's own"}
              </p>
              <p>{rule.text}</p>
              <ul class="rule-cites">
                {(cites.get(rule.id) ?? []).map((found) => (
                  <li key={found.id}>{found.text}</li>
                ))}
              </ul>
              {sayAbout(rule)}
            </li>
          ))}
        </ul>
      )}
      {rest.length > 0 && (
        <Fold name="rules-rest" class="rule-rest">
          <summary class="meta">
            {cited.length > 0
              ? `${count(rest.length, "other rule")} for code in force, which no finding cites`
              : `${count(rest.length, "rule")} for code in force, which no finding of this build cites`}
          </summary>
          <ul class="rule-lines">
            {rest.map((rule) => (
              <li key={rule.id} class="rule-line">
                <span class="tag">{KIND_WORDS[rule.kind]}</span>
                <span>{rule.text}</span>
                {sayAbout(rule)}
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </>
  );
}
