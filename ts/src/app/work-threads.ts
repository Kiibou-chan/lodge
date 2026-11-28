import { strip, workItemKind } from "#core";
import { NotFound } from "./errors.ts";
import type { Store } from "./ports.ts";
import { resolveRef, type State } from "./state.ts";

// The record or work item ref names.
export async function subjectOf(store: Store, state: State, ref: string): Promise<string> {
  const id = strip(ref).toLowerCase(),
    kind = workItemKind(id);
  if (kind === null) return resolveRef(state, ref);
  if (!(await store.workItem(id))) throw new NotFound(`no ${kind} named ${id}`);
  return id;
}
