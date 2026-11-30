import { call } from "./client.ts";

// The writing rules and the checks of agent text (`writing-rules`, `writing-check`), which the
// prototype's own server answers.
export type RuleKind = "word" | "structure" | "argument";
export interface Rule {
  readonly id: string;
  readonly name: string;
  readonly kind: RuleKind;
  readonly rule: string;
  readonly avoid: readonly string[];
  readonly prefer: readonly string[];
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
  readonly text: string;
  readonly findings: readonly Finding[];
}
export interface CheckedRun {
  readonly state: "redrafted" | "left";
  readonly rules: number;
  // How often an agent may redraft before the text is published with its findings.
  readonly limit: number;
  // The person's own wording of the published text, once she has revised it.
  readonly revision: string | null;
  readonly rounds: readonly Round[];
  readonly final: string;
  readonly left: readonly Finding[];
  readonly kept: readonly string[];
}
export type Check = { readonly state: "clean"; readonly rules: number } | CheckedRun;

export const listRules = () =>
  call<{ rules: readonly Rule[] }>("writing-rules").then((answer) => answer.rules);
export const saveRule = (rule: Rule) => call("writing-rule-set", { rule });
export const removeRule = (id: string) => call("writing-rule-remove", { id });
// The check of one text an agent wrote, or null when the text was never checked.
export const readCheck = (project: string, target: string) =>
  call<{ check: Check | null }>("writing-check", { project, target }).then(
    (answer) => answer.check,
  );
// The person's own wording in place of a text an agent published.
export const reviseText = (project: string, target: string, text: string) =>
  call("writing-revise", { project, target, text });
// What a check of a thread's message is filed under.
export const messageTarget = (thread: string, index: number) => `${thread}#${index}`;
