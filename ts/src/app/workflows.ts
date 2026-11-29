import { DEFAULT_PLAN, DEFAULT_TASK, END_STEP, parseWorkflow, type Workflow } from "#core";
import type { ActStamp } from "./act-model.ts";
import { LodgeError } from "./errors.ts";
import type { Actor } from "./ports.ts";
import type { ActHandler, Workflows } from "./workflow-ports.ts";

type Document = { readonly text: string; readonly workflow: Workflow };
type Change = {
  readonly documents: readonly Document[];
  readonly map: Readonly<Record<string, string>>;
  readonly adopt: boolean;
};
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function document(text: string): Document {
  const parsed = parseWorkflow(text);
  if (Array.isArray(parsed)) throw new LodgeError(parsed.map((p) => p.message).join("; "));
  return { text, workflow: parsed as Workflow };
}
function change(payload: unknown): Change {
  if (!object(payload)) throw new LodgeError("payload: an object with text, adopt, and map");
  for (const key of Object.keys(payload))
    if (!["text", "adopt", "map"].includes(key))
      throw new LodgeError(`unknown workflow field ${key}`);
  if (payload["adopt"] !== undefined && typeof payload["adopt"] !== "boolean")
    throw new LodgeError("adopt: a boolean");
  const adopt = payload["adopt"] === true;
  const map = payload["map"] ?? {};
  if (!object(map) || !Object.values(map).every((v) => typeof v === "string"))
    throw new LodgeError("map: an object from old step to new step");
  if (payload["text"] !== undefined && typeof payload["text"] !== "string")
    throw new LodgeError("text: workflow document text");
  if (!adopt && payload["text"] === undefined) throw new LodgeError("text: workflow document text");
  const documents =
    typeof payload["text"] === "string"
      ? [document(payload["text"])]
      : [document(DEFAULT_PLAN), document(DEFAULT_TASK)];
  for (const to of Object.values(map))
    if (!documents.some((d) => to === END_STEP || d.workflow.steps.some((s) => s.name === to)))
      throw new LodgeError(`the map names no step ${to}`);
  return { documents, map: map as Record<string, string>, adopt };
}
async function problems(
  workflows: Workflows,
  project: string,
  c: Change,
  startOnly: boolean,
): Promise<string[]> {
  const result: string[] = [];
  for (const d of c.documents) {
    const old = await workflows.current(project, d.workflow.kind);
    if (c.adopt && old)
      result.push(`the ${d.workflow.kind} workflow is already adopted; use lodge workflow set`);
    if (!c.adopt && !old) result.push("adopt a workflow first: lodge workflow adopt");
    if (
      startOnly &&
      (c.adopt || !old || JSON.stringify(old.workflow.steps) !== JSON.stringify(d.workflow.steps))
    )
      result.push("start-rules-change changes only start");
  }
  return result;
}
async function write(
  workflows: Workflows,
  project: string,
  actor: Actor,
  c: Change,
  stamp: ActStamp | null,
) {
  if (c.adopt) return workflows.adoptMany(project, actor, c.documents, c.map, stamp);
  const d = c.documents[0];
  if (!d) throw new Error("no workflow document");
  return workflows.set(project, actor, d.text, d.workflow, c.map, stamp);
}
export async function setWorkflow(
  workflows: Workflows,
  project: string,
  actor: Actor,
  payload: unknown,
): Promise<unknown> {
  if (actor.kind !== "person")
    throw new LodgeError("only a person sets a workflow directly; use relay");
  const c = change(payload),
    refused = await problems(workflows, project, c, false);
  if (refused.length) throw new LodgeError(refused.join("; "));
  return write(workflows, project, actor, c, null);
}
export function workflowChange(workflows: Workflows, startOnly = false): ActHandler {
  return {
    scope: "project",
    async check(project, _actor, payload) {
      try {
        const c = change(payload);
        const refused = await problems(workflows, project, c, startOnly);
        if (refused.length) return refused;
        for (const d of c.documents) await workflows.preview(project, d.workflow, c.map);
        return [];
      } catch (error) {
        if (error instanceof LodgeError) return [error.message];
        throw error;
      }
    },
    async apply(project, actor, payload, stamp) {
      const c = change(payload),
        refused = c.adopt && !startOnly ? [] : await problems(workflows, project, c, startOnly);
      if (refused.length) throw new LodgeError(refused.join("; "));
      const before = await Promise.all(
        c.documents.map((d) => workflows.current(project, d.workflow.kind)),
      );
      const effect = { before, after: c.documents };
      const written = await write(workflows, project, actor, c, { ...stamp, effect });
      return written === "already" ? "already" : effect;
    },
    async reversible() {
      return "a workflow change is never reversed; change it again";
    },
    async reverse() {
      throw new LodgeError("a workflow change is never reversed; change it again");
    },
  };
}
