// The shapes the writing operations answer with; `web/api/writing.ts` reads the same ones.
export type RuleKind = "word" | "structure" | "argument";

export interface Rule {
  readonly id: string;
  readonly name: string;
  readonly kind: RuleKind;
  readonly rule: string;
  readonly avoid: readonly string[];
  readonly prefer: readonly string[];
  // Where the rule came from, as the page shows it.
  readonly from: string;
  // A project's name, or null for every project.
  readonly project: string | null;
  // The texts the rule is checked against, or null for every text an agent writes.
  readonly applies: string | null;
}
export interface Finding {
  readonly rule: string;
  readonly name: string;
  readonly phrase: string;
  readonly problem: string;
  readonly fix: string;
}
interface Round {
  // The text as it stood when the round judged it.
  readonly text: string;
  readonly findings: readonly Finding[];
}
export interface Run {
  readonly rounds: readonly Round[];
  readonly final: string;
  // The findings still standing when the redrafts ran out.
  readonly left: readonly Finding[];
  // What the redrafts were held to: one line per check of the published text against the first.
  readonly kept: readonly string[];
}
// A question's options as data, so that the page can ask it as a choice and not as text.
export interface Choice {
  readonly options: readonly { readonly label: string; readonly text: string }[];
  // The place of the option the asker recommends, and why.
  readonly recommended: number;
  readonly reason: string;
}
export type Check =
  | { readonly state: "clean"; readonly rules: number }
  | ({
      readonly state: "redrafted" | "left";
      readonly rules: number;
      readonly limit: number;
      // The person's own wording of the published text, once she has revised it.
      readonly revision: string | null;
    } & Run);
