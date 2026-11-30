import type { RuleKind } from "../../api/writing.ts";

// The three kinds of rule, as gloss has them, in the order the page lists them.
export const KINDS: readonly {
  readonly kind: RuleKind;
  readonly title: string;
  readonly what: string;
}[] = [
  { kind: "word", title: "Words", what: "Which words a text uses." },
  { kind: "structure", title: "Structure", what: "How a text is laid out." },
  { kind: "argument", title: "Argument", what: "What a claim must come with." },
];
