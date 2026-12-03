// The waiting list and held items as the API sends them (`waiting-across`, `held`).
import type { PartWait } from "../../shared/partWaits.ts";

interface About {
  readonly id: string;
  readonly title: string | null;
}
interface TaskRef {
  readonly id: string;
  readonly title: string;
  readonly step: string;
}
interface Answer {
  readonly operation: string;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly needs: readonly string[];
}
interface Common {
  readonly project: string;
  readonly question: string;
  readonly options: readonly string[];
  readonly about: About | null;
  readonly task: TaskRef | null;
  readonly by: string;
  readonly at: string;
  readonly answers: readonly Answer[];
}
interface Start extends Common {
  readonly item: string;
  readonly agent: string;
  readonly starter: string;
}
type Flag =
  | { readonly kind: "silent"; readonly run: string; readonly since: string }
  | { readonly kind: "fix-round"; readonly step: string; readonly round: number };
// A question's options as data: what each means, and which one the asker recommends and why.
interface Choice {
  readonly options: readonly { readonly label: string; readonly text: string }[];
  readonly recommended: number;
  readonly reason: string;
}
export type ThreadItem = Common & {
  readonly kind: "thread";
  readonly choice?: Choice;
  readonly thread: string;
  readonly session: string | null;
};
export type ConfirmItem = Common & {
  readonly kind: "decision to confirm";
  readonly decision: string;
};
export type HeldItem = Common & {
  readonly kind: "held draft";
  readonly held: number;
  readonly state: "open" | "flagged";
};
export type GoItem = Common & { readonly kind: "go"; readonly basis: string | null };
export type FlagItem = Common & {
  readonly kind: "flag";
  readonly flags: readonly Flag[];
  readonly basis: string | null;
};
export type StartItem = Start & { readonly kind: "start"; readonly reason: "no-runner" | "held" };
export type StartedItem = Start & { readonly kind: "started"; readonly session: string };
// A contract, a plan, or a shape of the code that a project's chat proposed and that waits for
// the person's go there.
type ProposalItem = Common & {
  readonly kind: "proposal";
  readonly proposal: string;
  // The plan whose own chat proposed it; null for the project's chat.
  readonly thread: string | null;
};
export type WaitingItem =
  | PartWait
  | ThreadItem
  | ProposalItem
  | ConfirmItem
  | HeldItem
  | GoItem
  | FlagItem
  | StartItem
  | StartedItem;
export type WaitingKind = WaitingItem["kind"];

interface HeldDraft {
  readonly name: string;
  readonly text: string;
  readonly title?: string;
  readonly kind?: string;
  readonly statement?: string;
  readonly intro?: string;
  readonly problem?: string;
  readonly quote?: { readonly text: string; readonly where: string; readonly when: string } | null;
}
interface HeldCommon {
  readonly seq: number;
  readonly at: string;
  readonly by: string;
}
export type Held =
  | (HeldCommon & { readonly kind: "add"; readonly drafts: readonly HeldDraft[] })
  | (HeldCommon & {
      readonly kind: "message";
      readonly text: string | null;
      readonly where: string;
      readonly when: string;
    })
  | (HeldCommon & {
      readonly kind: "act";
      readonly act: string;
      readonly words: string;
      readonly where: string;
      readonly when: string | null;
      readonly state: "open" | "flagged";
      readonly status: string;
      readonly reversible: string | null;
    });
