import { type AgentKind, MAX_LIVE_PER_ROOT } from "#core";
import { begin, launchable, refused } from "./dispatch-launch.ts";
import type { DispatchDeps, LaunchAnswer } from "./dispatch-model.ts";
import { NotFound } from "./errors.ts";
import { type Actor, LODGE } from "./ports.ts";
import type { StartItem } from "./start-items.ts";
import type { StartVerdict } from "./start-rules.ts";
import { placing, stepOf } from "./step-runs.ts";

type Allowed = Extract<StartVerdict, { kind: "allowed" }>;
// Lodge's starts are roots of their task's chain; every live placement in those chains counts.
function verdictFor(
  deps: DispatchDeps,
  task: string,
  kind: AgentKind,
  only: string | null,
  assignee: string,
  hold: boolean,
): Allowed {
  const machines = deps.hub.online(assignee);
  const machine = machines.find(
    (m) => (only === null || m.id === only) && m.agents[kind] !== undefined,
  );
  return {
    kind: "allowed",
    starter: "lodge",
    parent: null,
    root: task,
    depth: 0,
    machine: machine?.id ?? null,
    mode: machine?.agents[kind] ?? "",
    flag: false,
    hold,
  };
}
export async function lodgeStart(
  deps: DispatchDeps,
  project: string,
  id: string,
  gaveUp: (project: string, session: string) => void,
  accepting: { readonly item: StartItem; readonly actor: Actor } | null = null,
  restored = false,
): Promise<LaunchAnswer | null> {
  const item = accepting?.item;
  const task = await launchable(deps, project, id, null);
  if (!("id" in task)) return task;
  const stores = deps.steps.workflow;
  const position = await stores?.positions.of(project, id);
  const stored = await stores?.workflows.current(project, task.kind);
  const chosen = stored?.workflow.steps.find((s) => s.name === position?.step);
  if (!chosen || !position || chosen.starts === "hand" || chosen.acts.kind !== "agent")
    return accepting ? refused("the task no longer offers this step start; dismiss it") : null;
  if (
    accepting &&
    (item?.step !== position.step ||
      item?.role !== chosen.acts.role ||
      item?.entry !== position.entry)
  )
    return refused("the task has moved since this start was offered; dismiss it");
  const runs = await deps.runs.all(project);
  if (
    runs.some(
      (r) => r.task === id && r.place?.step === position.step && r.place.entry === position.entry,
    )
  )
    return accepting ? refused("this step entry already has a run; dismiss this start") : null;
  if (
    !accepting &&
    (await deps.items.open(project)).some(
      (i) => i.task === id && i.step === position.step && i.entry === position.entry,
    )
  )
    return null;
  if (
    !accepting &&
    !restored &&
    (await deps.items.dismissed(project, id, position.step, position.entry))
  )
    return null;
  const online = deps.hub.online(task.assignee ?? "");
  const only = chosen.runsOn.startsWith("runner:") ? chosen.runsOn.slice(7) : null;
  const kind: AgentKind =
    item?.agent ??
    (chosen.runsOn === "cloud"
      ? "cloud"
      : ((["claude-code", "codex"] as const).find((a) =>
          online.some((m) => (only === null || m.id === only) && m.agents[a] !== undefined),
        ) ?? "claude-code"));
  const run = await stepOf(deps.steps, project, task, chosen.name, kind);
  if (typeof run === "string") return refused(run);
  let live = 0;
  for (const r of runs) {
    const placed = await deps.placements.ofSession(project, r.id);
    if (placed?.live && placed.root === id) live += 1;
  }
  if (live >= MAX_LIVE_PER_ROOT)
    return refused("the task's chain has reached the live session limit");
  const verdict = verdictFor(
    deps,
    id,
    kind,
    run.only,
    task.assignee ?? "",
    (await deps.starts.get(project)) === "held",
  );
  const start = { project, actor: LODGE, task, step: run.step, depth: 0, live };
  const problems = await deps.steps.gate.beforeStart(start);
  if (problems.length) return refused(problems.join("; "));
  if ((!accepting && (chosen.starts === "suggest" || verdict.hold)) || verdict.machine === null) {
    if (accepting)
      return refused("no runner for this step is online; start one, then accept again");
    const reason = verdict.machine === null ? "no-runner" : "held";
    const item = await deps.items.wait(project, {
      task: id,
      agent: kind,
      starter: "lodge",
      root: id,
      reason,
      step: chosen.name,
      role: chosen.acts.role,
      entry: position.entry,
    });
    return { kind: "waiting", item, reason };
  }
  if (
    accepting &&
    !(await deps.items.close(project, accepting.item.id, "launched", accepting.actor))
  )
    throw new NotFound(`no open start item ${accepting.item.id} in project ${project}`);
  const show = async (taskId: string) => (await deps.tasks(project).show(taskId)).task;
  return begin(
    deps,
    {
      project,
      actor: LODGE,
      task: id,
      agent: kind,
      subject: null,
      verdict,
      machine: verdict.machine,
      flag: false,
      start,
      ...(await placing(deps.steps, project, task, run, show)),
    },
    gaveUp,
  );
}
