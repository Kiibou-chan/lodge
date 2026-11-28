import { isAbsolute, normalize } from "node:path";
import { cloudSetup, isLoopbackHost, oneLine, PROJECT_NAME } from "#core";
import { configPath, type RunnerConfig, RunnerError } from "./config.ts";
import { readConfig, writeConfig } from "./config-file.ts";
import type { RunnerIo } from "./io.ts";
import { register } from "./register.ts";
import { serveRunner } from "./serve.ts";
import { websocketLink } from "./websocket-link.ts";

const HELP = [
  "usage: lodge runner <verb>",
  "",
  "Runs lodge sessions on this machine for the person who registered it.",
  "",
  "  register <server-url>            register this machine; reads the code from the lodge page",
  "                                   on standard input",
  "  add-project <project> <folder>   let sessions of a project run in a folder",
  "  list                             show the server, machine, projects, and agents",
  "  cloud-setup                      show what to set in a Claude Code cloud environment so its",
  "                                   sessions reach this server",
  "  serve                            connect to the server and run its sessions until SIGINT",
  "                                   or SIGTERM, which end every session first",
];
const USAGES: Readonly<Record<string, string>> = {
  register: "register <server-url>",
  "add-project": "add-project <project> <folder>",
  list: "list",
  "cloud-setup": "cloud-setup",
  serve: "serve",
};

function folderOf(text: string): string {
  if (!isAbsolute(text)) throw new RunnerError("give the folder as an absolute path");
  const folder = normalize(text);
  return folder.length > 1 ? folder.replace(/\/+$/u, "") : folder;
}
async function addProject(
  path: string,
  project: string,
  given: string,
  io: RunnerIo,
): Promise<void> {
  if (!PROJECT_NAME.pattern.test(project))
    throw new RunnerError(
      `${oneLine(project)} is not a project name; use lower-case letters, digits, and hyphens`,
    );
  const folder = folderOf(given);
  if (!io.isFolder(folder))
    throw new RunnerError(
      `${oneLine(folder)} is not a folder; give the folder the project is checked out in`,
    );
  const config = readConfig(path);
  const mapped = Object.hasOwn(config.projects, project) ? (config.projects[project] ?? []) : [];
  if (mapped.includes(folder)) {
    io.out(`${oneLine(folder)} is already mapped to ${project}`);
    return;
  }
  const settings = await io.folderSettings(folder);
  if (settings === null)
    throw new RunnerError(
      `${oneLine(folder)} names no lodge server; add [server] with url and project to its .lodge.toml`,
    );
  if (settings.server !== config.server || settings.project !== project)
    throw new RunnerError(
      `${oneLine(folder)} names ${oneLine(settings.server)}, project ${oneLine(settings.project)}, and this runner serves ${config.server}, project ${project}`,
    );
  writeConfig(path, {
    ...config,
    projects: { ...config.projects, [project]: [...mapped, folder] },
  });
  io.out(`added ${oneLine(folder)} for ${project}`);
  io.out("sessions started there run the folder's Claude Code settings and hooks unattended");
}
function list(config: RunnerConfig, io: RunnerIo): void {
  io.out(`server ${config.server}`);
  io.out(`machine ${config.machine}`);
  io.out(`session limit ${config.limit}`);
  const projects = Object.entries(config.projects);
  if (projects.length === 0)
    io.out("no projects; map one with lodge runner add-project <project> <folder>");
  for (const [project, folders] of projects)
    io.out(`project ${project}: ${folders.map(oneLine).join(", ")}`);
  const agents = Object.entries(config.agents);
  if (agents.length === 0) io.out("no agents; add one under agents in the config");
  for (const [kind, agent] of agents)
    io.out(
      `agent ${kind}: mode ${agent.mode || "none"}, runs ${oneLine(agent.executable.join(" "))}`,
    );
}
function printCloudSetup(config: RunnerConfig, io: RunnerIo): void {
  const { hostname, port } = new URL(config.server);
  const { steps, notes } = cloudSetup(hostname, port);
  for (const [i, step] of steps.entries()) io.out(`${i + 1}. ${step}`);
  io.out("");
  for (const note of notes) io.out(note);
  if (isLoopbackHost(hostname))
    io.err(`${hostname} is this machine; a cloud session reaches lodge only by a public name`);
}
async function verb(name: string, args: readonly string[], io: RunnerIo): Promise<void> {
  const path = configPath(io.env, io.home);
  if (name === "register") {
    const [url = ""] = args;
    const { server, machine, replaced } = await register(path, url, io);
    if (replaced !== null)
      io.out(
        `this replaces machine ${replaced.machine} on ${replaced.server}; revoke it on that server's lodge page`,
      );
    io.out(`registered this machine as ${machine} with ${server}`);
    io.out(`its config is ${path}`);
    io.out("map a project to a folder with lodge runner add-project <project> <folder>");
  } else if (name === "add-project") {
    const [project = "", folder = ""] = args;
    await addProject(path, project, folder, io);
  } else if (name === "cloud-setup") printCloudSetup(readConfig(path), io);
  else list(readConfig(path), io);
}
export async function runnerCommand(argv: readonly string[], io: RunnerIo): Promise<number> {
  if (argv.some((a) => a === "--help" || a === "-h")) {
    for (const line of HELP) io.out(line);
    return 0;
  }
  const [name = "", ...args] = argv;
  const usage = USAGES[name];
  if (usage === undefined || !Object.hasOwn(USAGES, name)) {
    io.err("usage: lodge runner <verb>; see lodge runner --help");
    return 2;
  }
  if (name === "register" && args.length > 1) {
    io.err(
      "lodge runner register: give the machine code on standard input, not as an argument, since other users of this machine can read arguments",
    );
    return 2;
  }
  if (args.length !== usage.split(" ").length - 1) {
    io.err(`usage: lodge runner ${usage}`);
    return 2;
  }
  if (name === "serve") return serveRunner(io, websocketLink);
  try {
    await verb(name, args, io);
    return 0;
  } catch (error) {
    if (!(error instanceof RunnerError || (error instanceof Error && "code" in error))) throw error;
    io.err(oneLine(`lodge runner ${name}: ${error.message}`));
    return 2;
  }
}
