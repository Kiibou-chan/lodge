import { dirname, isAbsolute, join } from "node:path";
import type { Timers } from "#core";
import { type AgentKind, MAX_DEPTH, MODES, type Refusal, type Start } from "#core";
import { deniedTools } from "./agent-claude.ts";
import { codexRuns } from "./agent-codex.ts";
import type { LOCAL_AGENTS } from "./agents.ts";
import { cloudStartArgs } from "./cloud-forms.ts";
import type { FolderSettings, RunnerConfig } from "./config.ts";
import { configPath } from "./config.ts";
import { pickFolder } from "./folders.ts";
import { lodgeLine, Refused } from "./local-agent.ts";
import type { LiveSession, Sessions } from "./sessions.ts";
import type { Spawner } from "./spawn.ts";

export interface CloudCall {
  readonly spawner: Spawner;
  readonly timers: Timers;
  // Aborted when the runner stops: the call stops its process and answers once it is gone.
  readonly signal: AbortSignal;
  readonly folder: string;
  // From the runner's config.
  readonly executable: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}
export interface CloudAgent {
  // Rejects with `Refused` before spawning when the prompt is over the argument limit.
  start(
    call: CloudCall,
    prompt: string,
  ): Promise<
    | { readonly kind: "started"; readonly cloud: string }
    | { readonly kind: "refused"; readonly reason: "untrusted-folder" | "no-cloud-id" }
  >;
  // Whether the cloud queued the text; rejects before spawning on a malformed cloud ID.
  followUp(call: CloudCall, cloud: string, text: string): Promise<boolean>;
}
export interface DaemonDeps {
  readonly config: RunnerConfig;
  readonly spawner: Spawner;
  readonly local: typeof LOCAL_AGENTS;
  // null until cloud starts are built: a cloud start is refused `agent-off`.
  readonly cloud: CloudAgent | null;
  readonly folders: FolderSettings;
  readonly timers: Timers;
  readonly random: (bytes: number) => Uint8Array;
  readonly log: (line: string) => void;
  readonly env: Readonly<Record<string, string | undefined>>;
  // Sent in `hello`; the server refuses another version.
  readonly version: string;
}

export type Launched =
  | {
      readonly kind: "started";
      readonly folder: string;
      readonly mode: string;
      readonly live: LiveSession;
    }
  | {
      readonly kind: "cloud";
      readonly folder: string;
      readonly executable: readonly string[];
      readonly prompt: string;
    }
  | { readonly kind: "refused"; readonly reason: Refusal };
type Agent = { readonly executable: readonly string[]; readonly mode: string };

function home(env: DaemonDeps["env"]): string | null {
  const value = env["HOME"];
  return value !== undefined && isAbsolute(value) ? value : null;
}
function folders(deps: DaemonDeps, homeFolder: string) {
  return {
    configFolder: dirname(configPath(deps.env, homeFolder)),
    claudeFolder: join(homeFolder, ".claude"),
  };
}
// Why Claude Code's permission rules cannot name this runner's folders, or null when they can.
export function ruleProblem(deps: DaemonDeps): string | null {
  const homeFolder = home(deps.env);
  if (homeFolder === null) return null;
  const { configFolder, claudeFolder } = folders(deps, homeFolder);
  try {
    deniedTools(configFolder, claudeFolder);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "a folder no rule can name";
  }
}
// The agents the hello names, each with its mode.
export function enabledAgents(deps: DaemonDeps): Record<string, string> {
  const enabled: Record<string, string> = {};
  for (const kind of ["claude-code", "codex", "cloud"] as const) {
    const agent = available(deps, kind);
    if (typeof agent !== "string") enabled[kind] = agent.mode;
  }
  return enabled;
}
// The config's entry for a kind this runner can start, or why not.
function available(deps: DaemonDeps, kind: AgentKind): Agent | Refusal {
  if (!Object.hasOwn(MODES, kind) || !Object.hasOwn(deps.config.agents, kind)) return "agent-off";
  const agent = deps.config.agents[kind] as Agent;
  if (kind === "codex" && !codexRuns(agent.mode)) return "mode-off";
  if (kind === "cloud") return deps.cloud === null ? "agent-off" : agent;
  if (!Object.hasOwn(deps.local, kind) || home(deps.env) === null) return "agent-off";
  if (kind === "claude-code" && ruleProblem(deps) !== null) return "agent-off";
  return agent;
}
function refused(reason: Refusal): Launched {
  return { kind: "refused", reason };
}
export function spawnRefusal(error: unknown, log: (line: string) => void): Refusal {
  if (error instanceof Refused) return error.reason;
  log(`spawn failed: ${error instanceof Error ? error.name : "not an error"}`);
  return "agent-off";
}
// Spawns a local start and adds it to `sessions` at once, so a stop that follows finds it.
function local(
  deps: DaemonDeps,
  sessions: Sessions,
  start: Start,
  agent: Agent,
  folder: string,
  token: string | null,
): Launched {
  const kind = start.agent as "claude-code" | "codex";
  const homeFolder = home(deps.env) as string;
  try {
    const session = deps.local[kind](
      deps.spawner,
      {
        executable: agent.executable,
        folder,
        prompt: `${lodgeLine(start.session, start.task, "start")}\n${start.brief}`,
        session: start.session,
        token,
        mode: agent.mode,
        ...folders(deps, homeFolder),
      },
      deps.env,
    );
    const live = { session: start.session, task: start.task, folder, agent: session };
    sessions.add(live);
    return { kind: "started", folder, mode: agent.mode, live };
  } catch (error) {
    return refused(spawnRefusal(error, deps.log));
  }
}
function cloud(start: Start, agent: Agent, folder: string): Launched {
  const prompt = `${lodgeLine(start.session, start.task, "cloud")}\n${start.brief}`;
  try {
    cloudStartArgs(prompt);
  } catch (error) {
    if (error instanceof Refused) return refused(error.reason);
    throw error;
  }
  return { kind: "cloud", folder, executable: agent.executable, prompt };
}
// What a cloud follow-up runs: the config's executable, in an empty folder of the runner's own,
// apart from its config and any project; null when cloud is off here.
export function followUpRun(
  deps: DaemonDeps,
): { readonly folder: string; readonly executable: readonly string[] } | null {
  const agent = available(deps, "cloud");
  const homeFolder = home(deps.env);
  if (typeof agent === "string" || homeFolder === null) return null;
  const state = deps.env["XDG_STATE_HOME"];
  const base = state && isAbsolute(state) ? state : join(homeFolder, ".local", "state");
  return { folder: join(base, "lodge", "follow-up"), executable: agent.executable };
}
// Checks a start against this runner's own config and state; null when `current` turned false.
// A local start is spawned here; a cloud start is answered with what to run.
export async function launch(
  deps: DaemonDeps,
  sessions: Sessions,
  start: Start,
  current: () => boolean,
): Promise<Launched | null> {
  if (sessions.get(start.session) !== undefined) return refused("malformed");
  if (start.depth > MAX_DEPTH) return refused("depth");
  const agent = available(deps, start.agent);
  if (typeof agent === "string") return refused(agent);
  if (start.mode !== agent.mode) return refused("mode-off");
  const isLocal = start.agent !== "cloud";
  if ((start.agent === "claude-code") !== (start.token !== null)) return refused("malformed");
  if (sessions.full) return refused("limit");
  const pick = await pickFolder(deps.config, start.project, (f) => sessions.busy(f), deps.folders);
  if (pick.kind === "refused") return refused(pick.reason);
  if (!current()) return null;
  if (!isLocal) return cloud(start, agent, pick.folder);
  return local(deps, sessions, start, agent, pick.folder, start.token);
}
