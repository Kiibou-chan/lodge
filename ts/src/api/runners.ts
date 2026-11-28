import {
  briefText,
  coreSettings,
  dispatcher,
  launchRuns,
  type Placements,
  ProjectTasks,
  person,
  type StartsSettings,
  startRules,
  taskBrief,
} from "#app";
import type { Timers } from "#core";
import type { ApiOptions, Runners } from "./options.ts";
import { runnerHub } from "./runner-hub.ts";
import { minter } from "./sessions.ts";

export interface RunnerPorts {
  readonly placements: Placements;
  readonly starts: StartsSettings;
  readonly lastEvent: (project: string, task: string) => Promise<number>;
  readonly timers: Timers;
}
const LODGE = person("server");

// The hub, and the dispatch over it, that launch and relay sessions on the people's runners.
export function runnersFor(options: Omit<ApiOptions, "runners">, ports: RunnerPorts): Runners {
  const { placements, starts, timers } = ports;
  const ids = { entropy: () => options.random(8) };
  const hub = runnerHub(
    () => dispatch,
    timers,
    (line) => options.log(`${line}\n`),
  );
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
    placements,
    items: options.startItems,
    rules: (project) =>
      startRules(
        { placements, tasks: options.tasks, starts, online: (who) => hub.online(who) },
        project,
      ),
    runs: {
      startRun: (project, ...rest) => runsOf(project).startRun(project, ...rest),
      endRun: (project, ...rest) => runsOf(project).endRun(project, ...rest),
      runOf: (project, session) => runsOf(project).runOf(project, session),
    },
    brief,
    tasks: (project) => new ProjectTasks(options.tasks, ids, project, LODGE),
    lastEvent: ports.lastEvent,
    write: async (project, actor, ref, raises, by, text) => {
      const lodge = options.lodgeFor(project, await settings(project), actor);
      return raises === null ? lodge.reply(ref, by, text) : lodge.ask(ref, raises, by, text);
    },
    close: async (project, thread, text) => {
      await options
        .lodgeFor(project, await settings(project), LODGE)
        .close(thread, "server", { text });
    },
  });
  return {
    dispatch,
    hub,
    placements,
    starts,
    timers,
    async read(project, task) {
      const seen = await ports.lastEvent(project, task);
      return { seen, brief: await brief(project, task) };
    },
  };
}
