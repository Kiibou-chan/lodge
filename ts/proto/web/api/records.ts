import { call } from "./client.ts";

// A record as lists and heads show it: a decision or a specification entry.
export interface Summary {
  readonly id: string;
  readonly kind: "decision" | "spec";
  readonly title: string;
  readonly statement: string;
  readonly status: "current" | "replaced" | "retired";
  readonly decidedBy: string;
  readonly date: string;
  readonly scope: string | null;
  readonly area: string | null;
  readonly flags: readonly string[];
}
interface Message {
  readonly by: string;
  readonly when: string;
  readonly where: string | null;
  // The person an agent relayed the words for.
  readonly for?: string;
  readonly text: string;
}
export interface Thread {
  readonly id: string;
  readonly about: string;
  readonly raises: string;
  readonly state: string;
  readonly messages: readonly Message[];
}
type Relation = readonly [label: string, id: string, status: string];
export interface Shown {
  readonly level1: Summary;
  // A decision's reasoning; an entry has its decisions in `changing` instead.
  readonly level2: string | null;
  readonly level3: {
    readonly quote: { readonly text: string; readonly where: string; readonly when: string } | null;
    readonly workItem: string | null;
    readonly links: readonly Relation[];
  };
  readonly changing: readonly Summary[];
  readonly threads: readonly Thread[];
  readonly confirmable: boolean;
}
interface Placed {
  readonly entry: Summary;
  // How far the entry is indented under the entries it rests on.
  readonly depth: number;
}
export interface Area {
  readonly name: string;
  readonly title: string;
  readonly intro: string;
  readonly placed: readonly Placed[];
}
export interface Listed {
  readonly more: number;
  readonly items: readonly Summary[];
}
const LIST_LIMIT = 100;

export const listProjects = () => call<readonly string[]>("projects");
export const readOutline = async (project: string) =>
  (await call<readonly [string, unknown, readonly Area[]]>("spec", { project, area: null }))[2];
// A decision with what ties it to the rest of the project.
export interface Decided extends Summary {
  // The specification entries it made or changed.
  readonly entries: readonly string[];
  // The task or plan it was made in.
  readonly task: string | null;
  readonly confirmable: boolean;
  // How many earlier decisions it stands in place of.
  readonly rewrites: number;
  // The decision this one only confirms, and the decision that confirms this one.
  readonly confirms: string | null;
  readonly confirmedBy: string | null;
}
export const readDecisions = async (project: string) =>
  (await call<{ readonly items: readonly Decided[] }>("decisions-placed", { project })).items;
export const searchRecords = async (project: string, query: string) =>
  (await call<Listed>("search", { project, query, filters: { status: "any" }, limit: LIST_LIMIT }))
    .items;
export const showRecord = (project: string, ref: string) =>
  call<Shown>("show", { project, ref, reasoning: true, provenance: true });
export const confirmRecord = (project: string, id: string, words: string) =>
  call("confirm", { project, ids: [id], words, area: null });
