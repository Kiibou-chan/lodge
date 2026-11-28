import { dirname, isAbsolute, join } from "node:path";
import type { Timers } from "#core";
import {
  type AgentKind,
  CLOUD_ARGUMENT_LIMIT,
  MAX_DEPTH,
  MODES,
  type Refusal,
  type Start,
} from "#core";
import type { LOCAL_AGENTS } from "./agents.ts";
import type { FolderSettings, RunnerConfig } from "./config.ts";
import { configPath } from "./config.ts";
import { pickFolder } from "./folders.ts";
import { lodgeLine, Refused } from "./local-agent.ts";
import type { LiveSession, Sessions } from "./sessions.ts";
import type { Spawner } from "./spawn.ts";

export interface CloudAgent {
  start(
    spawner: Spawner,
    folder: string,
    executable: readonly string[],
    prompt: string,
  ): Promise<
    | { readonly kind: "started"; readonly cloud: string }
    | { readonly kind: "refused"; readonly reason: "untrusted-folder" | "no-cloud-id" }
  >;
  followUp(
    spawner: Spawner,
    folder: string,
    executable: readonly string[],
    cloud: string,
    text: string,
  ): Promise<boolean>;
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
      readonly live: LiveSession | null;
      readonly cloud: string | null;
    }
  | { readonly kind: "refused"; readonly reason: Refusal };
type Agent = { readonly executable: readonly string[]; readonly mode: string };

// Codex `workspace-write` waits until the denied paths can be kept unwritable under it (call 15).
const WITHHELD: Readonly<Partial<Record<AgentKind, readonly string[]>>> = {
  codex: ["workspace-write"],
};

function home(env: DaemonDeps["env"]): string | null {
  const value = env["HOME"];
  return value !== undefined && isAbsolute(value) ? value : null;
}
// The config's entry for a kind this runner can start, or why not.
export function available(deps: DaemonDeps, kind: AgentKind): Agent | Refusal {
  if (!Object.hasOwn(MODES, kind) || !Object.hasOwn(deps.config.agents, kind)) return "agent-off";
  const agent = deps.config.agents[kind] as Agent;
  if (Object.hasOwn(WITHHELD, kind) && WITHHELD[kind]?.includes(agent.mode)) return "mode-off";
  if (kind === "cloud") return deps.cloud === null ? "agent-off" : agent;
  if (!Object.hasOwn(deps.local, kind) || home(deps.env) === null) return "agent-off";
  return agent;
}
function refused(reason: Refusal): Launched {
  return { kind: "refused", reason };
}
function spawnRefusal(error: unknown, log: (line: string) => void): Refusal {
  if (error instanceof Refused) return error.reason;
  if (!(error instanceof Error)) throw error;
  log(`spawn failed: ${error.name}`);
  return "agent-off";
}
function local(
  deps: DaemonDeps,
  start: Start,
  agent: Agent,
  folder: string,
  token: string,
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
        configFolder: dirname(configPath(deps.env, homeFolder)),
        claudeFolder: join(homeFolder, ".claude"),
      },
      deps.env,
    );
    return {
      kind: "started",
      folder,
      live: { session: start.session, task: start.task, folder, agent: session },
      cloud: null,
    };
  } catch (error) {
    return refused(spawnRefusal(error, deps.log));
  }
}
async function cloud(
  deps: DaemonDeps,
  start: Start,
  agent: Agent,
  folder: string,
): Promise<Launched> {
  const prompt = `${lodgeLine(start.session, start.task, "start")}\n${start.brief}`;
  if (new TextEncoder().encode(`--cloud=${prompt}`).length > CLOUD_ARGUMENT_LIMIT)
    return refused("brief-too-long");
  try {
    const answer = await deps.cloud?.start(deps.spawner, folder, agent.executable, prompt);
    if (answer === undefined) return refused("agent-off");
    return answer.kind === "started"
      ? { kind: "started", folder, live: null, cloud: answer.cloud }
      : refused(answer.reason);
  } catch (error) {
    return refused(spawnRefusal(error, deps.log));
  }
}
// Checks a start against this runner's own config and state; null when `current` turned false.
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
  if (isLocal && start.token === null) return refused("malformed");
  if (isLocal && sessions.full) return refused("limit");
  const pick = await pickFolder(deps.config, start.project, (f) => sessions.busy(f), deps.folders);
  if (pick.kind === "refused") return refused(pick.reason);
  if (!current()) return null;
  if (!isLocal) return cloud(deps, start, agent, pick.folder);
  return local(deps, start, agent, pick.folder, start.token as string);
}
