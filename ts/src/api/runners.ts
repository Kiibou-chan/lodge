import {
  briefText,
  coreSettings,
  type Dispatch,
  dispatcher,
  type LaunchAnswer,
  launchRuns,
  movingStarts,
  type Placements,
  ProjectTasks,
  person,
  relaying,
  SESSION_STEP_RUNS_OFF,
  type StartGate,
  type StartsSettings,
  startingWrites,
  startRules,
  taskBrief,
  workflowStartGate,
} from "#app";
import type { Timers } from "#core";
import type { ApiOptions, Runners } from "./options.ts";
import { runnerHub } from "./runner-hub.ts";
import { minter } from "./sessions.ts";

export interface RunnerPorts {
  readonly gate?: StartGate;
  readonly placements: Placements;
  readonly starts: StartsSettings;
  readonly lastEvent: (project: string, task: string) => Promise<number>;
  readonly timers: Timers;
}
const LODGE = person("server");

// The person a registered machine belongs to; null for an unknown one.
export async function machinePerson(options: Pick<ApiOptions, "accounts">, machine: string) {
  return (await options.accounts.machines()).find((m) => m.id === machine)?.person ?? null;
}
// options with the hub, and the dispatch over it, that launch sessions on the people's runners,
// and with lodges whose messages in a session's thread are relayed to the session.
export function withRunners(options: Omit<ApiOptions, "runners">, ports: RunnerPorts): ApiOptions {
  const { placements, starts, timers } = ports;
  const ids = { entropy: () => options.random(8) };
  const hub = runnerHub(
    () => events,
    timers,
    (line) => options.log(`${line}\n`),
  );
  const relay = relaying({
    hub,
    placements,
    store: (project) => options.projects.storeFor(project, LODGE),
    personOf: (machine) => machinePerson(options, machine),
    log: (line) => options.log(`${line}\n`),
  });
  const lodgeFor: ApiOptions["lodgeFor"] = (project, settings, actor) =>
    options.lodgeFor(project, settings, actor).notifying((t) => relay.afterPublish(project, t));
  const settings = async (project: string) =>
    coreSettings((await options.projects.settings(project)) ?? {});
  // A session token names its project, so the runs that mint one are made per project.
  const runsOf = (project: string) =>
    launchRuns({
      runs: options.runs,
      ids,
      mint: minter(options, project, null),
      revoke: (token) => options.accounts.revokeToken(token),
    });
  const brief = async (project: string, task: string) =>
    briefText(
      await taskBrief(
        {
          clock: options.clock,
          workflow: options.workflow,
          tasks: options.tasks,
          runs: options.runs,
          artefacts: options.artefacts,
          store: options.projects.storeFor(project, LODGE),
        },
        project,
        LODGE,
        task,
      ),
    );
  const dispatch = dispatcher({
    hub,
    starts,
    placements,
    items: options.startItems,
    rules: (project) =>
      startRules(
        { placements, tasks: options.tasks, starts, online: (who) => hub.online(who) },
        project,
      ),
    steps: {
      gate: ports.gate ?? (options.workflow ? workflowStartGate(options) : SESSION_STEP_RUNS_OFF),
      workflow: options.workflow ?? null,
      facts: options.facts ?? null,
    },
    runs: {
      all: options.runs.runs.bind(options.runs),
      startRun: (project, ...rest) => runsOf(project).startRun(project, ...rest),
      endRun: (project, ...rest) => runsOf(project).endRun(project, ...rest),
      runOf: (project, session) => runsOf(project).runOf(project, session),
    },
    brief,
    tasks: (project) => new ProjectTasks(options.tasks, ids, project, LODGE),
    lastEvent: ports.lastEvent,
    write: async (project, actor, ref, raises, by, text) => {
      const lodge = lodgeFor(project, await settings(project), actor);
      return raises === null ? lodge.reply(ref, by, text) : lodge.ask(ref, raises, by, text);
    },
    close: async (project, thread, text) => {
      await lodgeFor(project, await settings(project), LODGE).close(thread, "server", {
        text,
      });
    },
  });
  // A say sent before the runner answered the start is dropped by it, so a start resends.
  const restarted = async (project: string, answer: LaunchAnswer) => {
    if (answer.kind === "started") await relay.restart(project, answer.session);
    return answer;
  };
  const events: Dispatch = {
    ...dispatch,
    launch: async (actor, request) =>
      restarted(request.project, await dispatch.launch(actor, request)),
    acceptStart: async (actor, project, item, seen) =>
      restarted(project, await dispatch.acceptStart(actor, project, item, seen)),
    declined: (machine, session) => relay.declined(machine, session),
    reply: async (machine, session, text) => {
      await dispatch.reply(machine, session, text);
      await relay.answered(machine, session);
    },
    // A cloud reply ends the session's turn as a reply frame does, so a declined follow-up goes again.
    cloudReply: async (project, reply) => {
      const replied = await dispatch.cloudReply(project, reply);
      if (replied !== null) await relay.answered(replied.machine, replied.session);
      return replied;
    },
    welcomed: (machine) => relay.resend(machine),
  };
  const runners: Runners = {
    dispatch: events,
    hub,
    placements,
    starts,
    timers,
    enterStep: entered,
    async read(project, task) {
      const seen = await ports.lastEvent(project, task);
      return { seen, brief: await brief(project, task) };
    },
  };
  // Gate dependencies are the task, its parent, and its earlier siblings.
  // Flagged moves become eligible for unattended consequences only on Confirm.
  async function entered(project: string, id: string, restored = false) {
    const stores = options.workflow;
    if (!stores) return;
    const tasks = await options.tasks.tasks(project);
    const moved = tasks.find((t) => t.id === id);
    const candidates = tasks.filter(
      (t) => t.id === id || t.parent === id || (moved?.parent != null && t.parent === moved.parent),
    );
    const history = await options.projects.storeFor(project, LODGE).actHistory();
    for (const task of candidates) {
      const earlier = tasks.slice(0, tasks.indexOf(task));
      const dependencies = [
        task.id,
        ...(task.parent === null
          ? []
          : [task.parent, ...earlier.filter((t) => t.parent === task.parent).map((t) => t.id)]),
      ];
      const moves = await Promise.all(dependencies.map((t) => stores.positions.moves(project, t)));
      if (
        moves.some((ms) => {
          const relayed = ms.at(-1)?.relayed;
          return relayed != null && history.some((h) => h.seq === relayed && h.state === "flagged");
        })
      )
        continue;
      try {
        const answer = await dispatch.enterStep(project, task.id, restored && task.id === id);
        if (answer?.kind === "refused") options.log(`${answer.why}\n`);
        if (answer) await restarted(project, answer);
      } catch (error) {
        options.log(`step start on ${task.id} failed: ${String(error)}\n`);
      }
    }
  }
  const writes =
    options.workflow &&
    startingWrites(options.tasks, options.workflow.workflows, options.workflow.positions, entered);
  const workflow = options.workflow &&
    writes && {
      ...options.workflow,
      workflows: writes.workflows,
      positions: movingStarts(options.workflow.positions, entered),
    };
  return {
    ...options,
    ...(writes ? { tasks: writes.tasks } : {}),
    ...(workflow ? { workflow } : {}),
    lodgeFor,
    runners,
  };
}
