import { homedir } from "node:os";
import {
  ACT_HANDLERS,
  type ApiOptions,
  listen,
  lodgesOver,
  serverCommand,
  withoutYamlLogging,
  withRunners,
} from "#api";
import {
  agent,
  type Clock,
  Exporters,
  exportFailedLine,
  exportingProjects,
  LodgeError,
  type Projects,
} from "#app";
import {
  CliError,
  folderSettings,
  hookContextFor,
  hookSender,
  readTranscripts,
  run,
  zeroTwoCoreTable,
} from "#cli";
import type { Timers } from "#core";
import {
  exportStore,
  gitFacts,
  isFolder,
  readStore,
  repoRootOf,
  resolvePath,
  writeBytes,
} from "#git";
import { run as runHook } from "#hook";
import { runnerCommand } from "#runner";
import {
  openDatabase,
  placeOnCreate,
  runnerStores,
  SqliteAccounts,
  SqliteArtefacts,
  SqliteClaims,
  SqliteExportTargets,
  SqlitePositions,
  SqliteProjects,
  SqliteRuns,
  SqliteSettings,
  SqliteStartItems,
  SqliteWorkflows,
  taskPlace,
  tasksCheckingArtefacts,
} from "#store";
import pkg from "../package.json" with { type: "json" };

withoutYamlLogging(process.env);

const clock: Clock = {
  now: () => ({ epochMs: Date.now(), offsetMinutes: -new Date().getTimezoneOffset() }),
  sleep: (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000)),
};
const timers: Timers = {
  every(ms, run) {
    const id = setInterval(run, ms);
    return () => clearInterval(id);
  },
  after(ms, run) {
    const id = setTimeout(run, ms);
    return () => clearTimeout(id);
  },
};
const random = (bytes: number) => crypto.getRandomValues(new Uint8Array(bytes));
const ids = { entropy: () => random(8) };
const out = (text: string) => {
  process.stdout.write(text);
};
const err = (text: string) => {
  process.stderr.write(text);
};
let serving: { exporters: Exporters; projects: Projects } | undefined;
const argv = process.argv.slice(2);
process.exitCode =
  argv[0] === "runner"
    ? await runnerCommand(argv.slice(1), {
        env: process.env,
        home: homedir(),
        fetch,
        version: pkg.version,
        out: (line) => out(`${line}\n`),
        err: (line) => err(`${line}\n`),
        folderSettings,
        readCode: async () => {
          if (process.stdin.isTTY) err("machine code from the lodge page: ");
          for await (const line of console) return line;
          return "";
        },
        which: (name) => Bun.which(name),
        isFolder,
        realPath: resolvePath,
        timers,
      })
    : argv[0] === "server"
      ? await serverCommand(argv.slice(1), {
          out,
          err,
          listen: async (fetch, host, port, sockets) => {
            if (serving) {
              const { exporters, projects } = serving;
              void exporters
                .start(await projects.names())
                .catch((error: unknown) =>
                  err(
                    `lodge: starting exports failed: ${error instanceof Error ? error.message : String(error)}\n`,
                  ),
                );
            }
            await listen(fetch, host, port, sockets);
          },
          open: async (data) => {
            const database = await openDatabase(data);
            const accounts = new SqliteAccounts(database, clock);
            const inner = new SqliteProjects(database, clock);
            const targets = new SqliteExportTargets(database, clock);
            const artefacts = new SqliteArtefacts(database, clock, taskPlace);
            const exporters = new Exporters({
              clock,
              targets,
              storeFor: (project) => inner.storeFor(project, agent("exporter")),
              write: exportStore,
              failed: (project, error) => err(exportFailedLine(project, error)),
            });
            const projects = exportingProjects(inner, (project) => {
              void exporters
                .written(project)
                .catch((error: unknown) => err(exportFailedLine(project, error)));
            });
            serving = { exporters, projects };
            const workflow = {
              workflows: new SqliteWorkflows(database, clock),
              positions: new SqlitePositions(database, clock),
              claims: new SqliteClaims(database, clock),
              settings: new SqliteSettings(database, clock),
            };
            const options: ApiOptions = {
              workflow,
              facts: gitFacts,
              acts: Object.fromEntries(
                Object.entries(ACT_HANDLERS).map(([kind, make]) => [kind, make(workflow)]),
              ),
              moving: {
                targets,
                exporters,
                read: async (repository, rev, settingsRev) => {
                  const copy = await readStore(repository, rev, settingsRev);
                  try {
                    return {
                      ...copy,
                      settings: copy.settings === null ? {} : zeroTwoCoreTable(copy.settings),
                    };
                  } catch (error) {
                    if (error instanceof CliError) throw new LodgeError(error.message);
                    throw error;
                  }
                },
              },
              accounts,
              projects,
              runs: new SqliteRuns(database, clock),
              startItems: new SqliteStartItems(database, clock),
              tasks: tasksCheckingArtefacts(database, clock, artefacts, placeOnCreate(clock)),
              artefacts,
              lodgeFor: lodgesOver(projects, clock, ids),
              clock,
              random,
              version: pkg.version,
              log: err,
            };
            return {
              options: withRunners(options, { ...runnerStores(database, clock), timers }),
            };
          },
        })
      : await run(argv, {
          cwd: argv[0] === "hook" ? (hookCwd() ?? "") : process.cwd(),
          env: process.env,
          fetch,
          out,
          err,
          version: pkg.version,
          writeBytes,
          terminal: process.stdout.isTTY === true,
          hook: () =>
            runHook(
              () => Bun.stdin.text(),
              out,
              (edited) => hookContextFor(edited, { repoRootOf, isFolder }),
              resolvePath,
              hookCwd(),
              {
                env: process.env,
                transcripts: (path) => readTranscripts(path, homedir()),
                send: hookSender({ fetch, version: pkg.version, env: process.env }),
              },
            ),
        });

function hookCwd(): string | null {
  try {
    return process.cwd();
  } catch {
    return null;
  }
}
