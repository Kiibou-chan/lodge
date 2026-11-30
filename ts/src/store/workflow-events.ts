import type { Selectable, Transaction } from "kysely";
import {
  type ClaimCheck,
  decodeUtf8,
  encodeUtf8,
  type ProcessSettings,
  type StepMove,
  type StepPosition,
  type StoredActRules,
  type StoredWorkflow,
  type TaskKind,
  type Workflow,
} from "#core";
import type { Tables } from "./schema.ts";

export const WORKFLOW_SET = "workflow-set";
export const STEP_PLACED = "step-placed";
export const STEP_MOVED = "step-moved";
export const CLAIM_CHECKED = "claim-checked";
export const PROCESS_SET = "process-set";
export const ACT_RULES_SET = "act-rules-set";
export const WITHDRAWN_REASON = "checked against a reversed setting";
type Row = Selectable<Tables["events"]>;
type Apply = (tx: Transaction<Tables>, row: Row) => Promise<void>;
interface WorkflowSetBody {
  readonly kind: TaskKind;
  readonly text: string;
  readonly workflow: Workflow;
}
// A placement or a move: the position before it (null for a placement) and after it.
export interface StepBody {
  readonly move: StepMove;
  readonly before: StepPosition | null;
  readonly after: StepPosition;
}
// withdraw: the claim checks this version withdraws, by seq.
export interface ProcessSetBody {
  readonly settings: ProcessSettings;
  readonly withdraw: readonly number[];
  // Settings versions invalidated by this reversal, including checks still in flight.
  readonly withdrawnSettings?: readonly number[];
}
// A project's settings row: settings null and version 0 until the first process-set.
export interface SettingsRow {
  readonly settings: ProcessSettings | null;
  readonly version: number;
  readonly acts: StoredActRules;
}
function json(value: unknown): Uint8Array {
  return encodeUtf8(JSON.stringify(value));
}
function bodyOf<T>(row: { readonly body: Uint8Array }): T {
  return JSON.parse(decodeUtf8(row.body)) as T;
}
export function storedWorkflow(project: string, row: { seq: number; body: Uint8Array }) {
  const { text, workflow, by, at } = bodyOf<Omit<StoredWorkflow, "project" | "version">>(row);
  return { project, version: row.seq, text, workflow, by, at } satisfies StoredWorkflow;
}
export async function settingsRow(tx: Transaction<Tables>, project: string): Promise<SettingsRow> {
  const row = await tx
    .selectFrom("process_settings")
    .select("body")
    .where("project", "=", project)
    .executeTakeFirst();
  return row ? bodyOf<SettingsRow>(row) : { settings: null, version: 0, acts: {} };
}
async function writeSettings(tx: Transaction<Tables>, project: string, row: SettingsRow) {
  const body = json(row);
  await tx
    .insertInto("process_settings")
    .values({ project, body })
    .onConflict((c) => c.column("project").doUpdateSet({ body }))
    .execute();
}
const applyWorkflowSet: Apply = async (tx, row) => {
  const { kind, text, workflow } = bodyOf<WorkflowSetBody>(row);
  const body = json({ text, workflow, by: row.actor, at: row.at });
  await tx
    .insertInto("workflows")
    .values({ project: row.project, kind, seq: row.seq, body })
    .execute();
};
const applyStep: Apply = async (tx, row) => {
  const { after } = bodyOf<StepBody>(row);
  const body = json(after);
  await tx
    .insertInto("step_positions")
    .values({ project: row.project, task: after.task, body })
    .onConflict((c) => c.columns(["project", "task"]).doUpdateSet({ body }))
    .execute();
};
const applyClaim: Apply = async (tx, row) => {
  const check = bodyOf<ClaimCheck>(row);
  await tx
    .insertInto("claim_checks")
    .values({ project: row.project, seq: row.seq, task: check.task, body: row.body })
    .execute();
};
const applyProcessSet: Apply = async (tx, row) => {
  const { settings, withdraw } = bodyOf<ProcessSetBody>(row);
  const { acts } = await settingsRow(tx, row.project);
  await writeSettings(tx, row.project, { settings, version: row.seq, acts });
  for (const seq of withdraw) {
    const claim = await tx
      .selectFrom("claim_checks")
      .select("body")
      .where("project", "=", row.project)
      .where("seq", "=", seq)
      .executeTakeFirstOrThrow();
    const withdrawn: ClaimCheck = {
      ...bodyOf<ClaimCheck>(claim),
      outcome: "unknown",
      reason: WITHDRAWN_REASON,
      withdrawn: true,
    };
    await tx
      .updateTable("claim_checks")
      .set({ body: json(withdrawn) })
      .where("project", "=", row.project)
      .where("seq", "=", seq)
      .execute();
  }
};
const applyActRules: Apply = async (tx, row) => {
  const { acts } = bodyOf<{ acts: StoredActRules }>(row);
  const { settings, version } = await settingsRow(tx, row.project);
  await writeSettings(tx, row.project, { settings, version, acts });
};
// The workflow kinds and their apply functions, for WORK_ITEM_EVENTS.
export const WORKFLOW_EVENTS: readonly (readonly [string, Apply])[] = [
  [WORKFLOW_SET, applyWorkflowSet],
  [STEP_PLACED, applyStep],
  [STEP_MOVED, applyStep],
  [CLAIM_CHECKED, applyClaim],
  [PROCESS_SET, applyProcessSet],
  [ACT_RULES_SET, applyActRules],
];
export const WORKFLOW_TABLES = [
  "workflows",
  "step_positions",
  "claim_checks",
  "process_settings",
] as const;
