import type { DeskSession } from "./types.ts";

type Ask = (operation: string, body: Record<string, unknown>) => Promise<unknown>;
interface Run {
  readonly id: string;
  readonly task: string;
  readonly agent: string;
  readonly started: string;
  readonly status: string | null;
  readonly steps: DeskSession["steps"];
  readonly ended: { readonly by: string; readonly at: string } | null;
  readonly stamp: { readonly step: string } | null;
}

// A session the server itself knows, as the Sessions place shows one: it reported its status and
// steps, and no conversation is kept for it.
export async function runAsSession(ask: Ask, project: string, session: string) {
  const run = (await ask("session-show", { project, session })) as Run;
  const view = (await ask("brief", { project, task: run.task })) as {
    readonly task: { readonly title: string };
  };
  const shown: DeskSession = {
    id: run.id,
    project,
    task: { id: run.task, title: view.task.title, step: run.stamp?.step ?? "" },
    agent: run.agent,
    machine: "",
    started: run.started,
    ended: run.ended && { at: run.ended.at, why: `Ended by ${run.ended.by}.` },
    state: "working",
    status: run.status ?? "It has reported no status.",
    steps: run.steps,
    messages: [],
  };
  return shown;
}
