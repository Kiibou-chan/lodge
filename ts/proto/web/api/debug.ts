import { call } from "./client.ts";

// One thing a model did for a project's chat (kept and answered by the prototype's server): a
// step of the session's turn, or one question an automatic check put to a model of its own.
export type Traced = { readonly at: string } & (
  | {
      readonly kind: "turn";
      // What the session was handed.
      readonly prompt: string;
      // Names the instruction text the turn ran under.
      readonly rules: string;
      // Whether the turn continues the conversation of the turn before.
      readonly resumed: boolean;
    }
  // What the model thought, as the summary its output carries of it.
  | { readonly kind: "thinking"; readonly text: string }
  // What it wrote outside any tool.
  | { readonly kind: "text"; readonly text: string }
  | {
      readonly kind: "use";
      readonly id: string;
      readonly message?: string;
      readonly name: string;
      readonly input: Readonly<Record<string, unknown>>;
    }
  | {
      readonly kind: "result";
      readonly id: string;
      readonly failed: boolean;
      readonly text: string;
    }
  | { readonly kind: "end"; readonly ms: number | null; readonly cost: number | null }
  | { readonly kind: "failed"; readonly text: string }
  | {
      readonly kind: "check";
      readonly prompt: string;
      readonly answer: string;
      readonly thinking: readonly string[];
      readonly ms: number;
    }
  // How one automatic check ended: what it looked at, what it found, and whether that waits
  // for the person because of it.
  | {
      readonly kind: "checked";
      readonly of: "record" | "point" | "reply" | "assumed" | "entries" | "merged";
      readonly about: string;
      readonly title: string;
      readonly outcome: "clean" | "found" | "failed";
      readonly findings: readonly { readonly text: string; readonly reasoning?: true }[];
      readonly waits: boolean;
    }
);
export type TracedOf<K extends Traced["kind"]> = Extract<Traced, { kind: K }>;

// The entries of a chat from one on, and where the next read starts.
export const readDebug = (project: string, from: number) =>
  call<{ entries: readonly Traced[]; next: number }>("debug-read", { project, from });
export const readRules = (rules: string) => call<{ text: string | null }>("debug-rules", { rules });
