import type { CodeRuleKind } from "../../../shared/codeRules.ts";

// The three kinds of rule for code, as the page names them.
export const KIND_WORDS: Readonly<
  Record<CodeRuleKind, { readonly title: string; readonly what: string }>
> = {
  architecture: {
    title: "Architecture",
    what: "How the code is divided. Planners get these too, for the shape of the code.",
  },
  workflow: { title: "Workflow", what: "How a builder works." },
  code: { title: "How code is written", what: "What each file reads like." },
};
