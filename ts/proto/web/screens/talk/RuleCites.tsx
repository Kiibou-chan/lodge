import RULES from "../../../TALK-RULES.md" with { type: "text" };
import { Markdown } from "../../parts/Markdown.tsx";
import { citedRules, ruleTexts } from "./ruleWords.ts";

const TEXTS = ruleTexts(RULES);

// A line of a check, with the words of each rule it cites by number under it, folded.
export function RuleCites({ text }: { readonly text: string }) {
  const rules = citedRules(text).filter((id) => TEXTS.has(id));
  return (
    <>
      {text}
      {rules.map((id) => (
        <details key={id} class="rule-cite">
          <summary>Rule {id}</summary>
          <Markdown text={TEXTS.get(id) ?? ""} />
        </details>
      ))}
    </>
  );
}
