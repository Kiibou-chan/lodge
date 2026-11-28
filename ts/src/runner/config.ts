import { isAbsolute, join, resolve } from "node:path";
import { type AgentKind, isMachineId, MODES, PROJECT_NAME, serverUrl } from "#core";

export class RunnerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RunnerError";
  }
}
interface AgentConfig {
  readonly executable: readonly string[];
  readonly mode: string;
}
export interface RunnerConfig {
  readonly server: string;
  readonly machine: string;
  readonly token: string;
  readonly projects: Readonly<Record<string, readonly string[]>>;
  readonly agents: Readonly<Partial<Record<AgentKind, AgentConfig>>>;
  readonly limit: number;
}
// A folder's `.lodge.toml` server URL and project, or null when it names none or cannot be read.
export type FolderSettings = (
  folder: string,
) => Promise<{ readonly server: string; readonly project: string } | null>;

export const DEFAULT_LIMIT = 2;
const LIMIT_MAX = 64;
const KEYS = ["server", "machine", "token", "projects", "agents", "limit"];
const MACHINE_TOKEN = /^lodgem_[0-9a-z]{1,256}$/u;
const KINDS = Object.keys(MODES) as AgentKind[];

export function isMachineToken(text: string): boolean {
  return MACHINE_TOKEN.test(text);
}
function fail(message: string): never {
  throw new RunnerError(`runner.json: ${message}`);
}
export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function known(value: Record<string, unknown>, keys: readonly string[], where: string): void {
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`${where}unknown key ${key}`);
}
function projectsOf(value: unknown): Record<string, readonly string[]> {
  if (!isObject(value)) fail("projects must be an object");
  const projects: Record<string, readonly string[]> = Object.create(null);
  for (const [name, folders] of Object.entries(value)) {
    if (!PROJECT_NAME.pattern.test(name)) fail(`projects.${name} is not a project name`);
    if (!Array.isArray(folders)) fail(`projects.${name} must be a list of folders`);
    folders.forEach((folder: unknown, index) => {
      if (typeof folder !== "string" || !isAbsolute(folder))
        fail(`projects.${name}[${index}] must be an absolute folder`);
    });
    // One folder is one entry, however it is written, since a session's folder is compared as text.
    projects[name] = [...new Set((folders as string[]).map((folder) => resolve(folder)))];
  }
  return projects;
}
function agentOf(kind: AgentKind, value: unknown): AgentConfig {
  const where = `agents.${kind}`;
  if (!isObject(value)) fail(`${where} must be an object`);
  known(value, ["executable", "mode"], `${where}: `);
  for (const key of ["executable", "mode"])
    if (!Object.hasOwn(value, key)) fail(`${where}: missing ${key}`);
  const { executable, mode } = value;
  if (
    !Array.isArray(executable) ||
    executable.length === 0 ||
    !executable.every((part) => typeof part === "string" && part !== "")
  )
    fail(`${where}.executable must be a non-empty list of non-empty texts`);
  if (executable.slice(1).some((part) => part.startsWith("-")))
    fail(`${where}.executable may not hold flags; the runner passes them`);
  const modes = MODES[kind];
  if (modes.length === 0 ? mode !== "" : typeof mode !== "string" || !modes.includes(mode))
    fail(`${where}.mode must be ${modes.length === 0 ? '""' : `one of ${modes.join(", ")}`}`);
  return { executable: executable as string[], mode: mode as string };
}
function agentsOf(value: unknown): Partial<Record<AgentKind, AgentConfig>> {
  if (!isObject(value)) fail("agents must be an object");
  const agents: Partial<Record<AgentKind, AgentConfig>> = Object.create(null);
  for (const [name, agent] of Object.entries(value)) {
    const kind = KINDS.find((k) => k === name);
    if (kind === undefined) fail(`agents.${name} is not an agent kind`);
    agents[kind] = agentOf(kind, agent);
  }
  return agents;
}
export function parseConfig(text: string): RunnerConfig {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    fail("not JSON");
  }
  if (!isObject(value)) fail("not a JSON object");
  known(value, KEYS, "");
  for (const key of ["server", "machine", "token"])
    if (!Object.hasOwn(value, key)) fail(`missing ${key}`);
  const { server, machine, token } = value;
  const url = typeof server === "string" ? serverUrl(server) : null;
  if (url === null) fail("server must be an https URL, or an http URL on this machine");
  if (typeof machine !== "string" || !isMachineId(machine)) fail("machine must be an m- ID");
  if (typeof token !== "string" || !isMachineToken(token))
    fail("token must be a machine token, lodgem_…");
  const limit = Object.hasOwn(value, "limit") ? value["limit"] : DEFAULT_LIMIT;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > LIMIT_MAX)
    fail(`limit must be a whole number from 1 to ${LIMIT_MAX}`);
  return {
    server: url,
    machine,
    token,
    projects: projectsOf(Object.hasOwn(value, "projects") ? value["projects"] : {}),
    agents: agentsOf(Object.hasOwn(value, "agents") ? value["agents"] : {}),
    limit,
  };
}
export function configText(config: RunnerConfig): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}
export function configPath(
  env: Readonly<Record<string, string | undefined>>,
  home: string,
): string {
  const xdg = env["XDG_CONFIG_HOME"];
  const base = xdg && isAbsolute(xdg) ? xdg : join(home, ".config");
  return join(base, "lodge", "runner.json");
}
