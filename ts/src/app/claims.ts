import { type ClaimCheck, END_STEP } from "#core";
import { LodgeError, NotFound } from "./errors.ts";
import type { MoveDeps } from "./move-actors.ts";
import { settleTask } from "./moves.ts";
import { LODGE } from "./ports.ts";
import type { RunStep } from "./run-model.ts";
import { runPlace } from "./step-runs.ts";
import { stampOf } from "./time.ts";
import type { FactAnswer, GitFacts } from "./workflow-ports.ts";

export async function checkTask(
  deps: MoveDeps & { readonly facts?: GitFacts },
  project: string,
  id: string,
) {
  const tasks = await deps.tasks.tasks(project);
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new NotFound(`no task named ${id}`);
  const stores = deps.workflow;
  if (!stores) throw new LodgeError("this project follows no workflow");
  const position = await stores.positions.of(project, id);
  const stored = await stores.workflows.current(project, task.kind);
  if (!position || !stored) throw new LodgeError(`${id} follows no workflow`);
  const step = stored.workflow.steps.find((s) => s.name === position.step);
  if (!step && position.step !== END_STEP)
    throw new LodgeError(`${id} is at no step of its workflow`);
  const settings = await stores.settings.of(project);
  const branch = task.branch ?? tasks.find((t) => t.id === task.parent)?.branch ?? null;
  const runs = (await deps.runs.runs(project)).filter((r) => r.task === id);
  const reports: { report: RunStep; tip: string | null }[] = [];
  for (const run of runs) {
    const place = await runPlace({ runs: async () => runs }, project, run.id);
    if (place?.step === position.step && place.entry === position.entry)
      for (const report of run.steps) reports.push({ report, tip: place.tip });
  }
  const unknown = (reason: string): FactAnswer => ({ outcome: "unknown", reason });
  const check = async (
    item: string,
    kind: NonNullable<ClaimCheck["kind"]>,
  ): Promise<FactAnswer> => {
    if (kind === "gate") return unknown("a runner is needed to check the gate");
    if (settings.repository === null) return unknown("no repository is set");
    if (!deps.facts) return unknown("repository facts are unavailable");
    if (branch === null) return unknown("no task branch is set");
    const matching = reports.filter((r) => r.report.text === item);
    if (kind === "merged") {
      const targets = matching.length
        ? matching.map((r) => r.report.into ?? settings.base)
        : [settings.base];
      let answer = unknown("the branch merge is unknown");
      for (const target of targets) {
        answer = await deps.facts.merged(settings.repository, branch, target);
        if (answer.outcome === "confirmed") return answer;
      }
      return answer;
    }
    let answer = unknown("no commit is reported for this item at this step and entry");
    for (const { report, tip } of matching) {
      if (!report.commit) continue;
      answer =
        kind === "commit"
          ? await deps.facts.commitOn(
              settings.repository,
              report.commit,
              branch,
              settings.base,
              tip,
            )
          : await deps.facts.pushed(settings.repository, settings.remote, branch, report.commit);
      if (answer.outcome === "confirmed") return answer;
    }
    return answer;
  };
  const checks: ClaimCheck[] = [];
  for (const item of step?.checklist ?? []) {
    if (item.check === null) continue;
    checks.push(
      await stores.claims.record(project, LODGE, {
        task: id,
        step: position.step,
        entry: position.entry,
        item: item.item,
        kind: item.check,
        ...(await check(item.item, item.check)),
        settings: settings.seq,
        withdrawn: false,
        at: stampOf(deps.clock.now()),
      }),
    );
  }
  return { checks, settled: await settleTask(deps, project, id) };
}
