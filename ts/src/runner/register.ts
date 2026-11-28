import { isMachineId, oneLine, serverUrl } from "#core";
import {
  DEFAULT_LIMIT,
  isMachineToken,
  isObject,
  type RunnerConfig,
  RunnerError,
} from "./config.ts";
import { NoConfig, readConfig, writeConfig } from "./config-file.ts";

export interface RegisterIo {
  readonly fetch: typeof fetch;
  readonly version: string;
}
function existing(path: string): RunnerConfig | null {
  try {
    return readConfig(path);
  } catch (error) {
    if (!(error instanceof NoConfig)) throw error;
    return null;
  }
}
async function exchange(
  url: string,
  code: string,
  io: RegisterIo,
): Promise<{ readonly machine: string; readonly token: string }> {
  let response: Response;
  try {
    response = await io.fetch(
      new Request(`${url}/api/v1/machine-register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        redirect: "error",
      }),
    );
  } catch (error) {
    throw new RunnerError(
      oneLine(`cannot reach ${url}: ${error instanceof Error ? error.message : String(error)}`),
    );
  }
  const theirs = response.headers.get("Lodge-Version");
  if (theirs === null) throw new RunnerError(`${url} does not answer as a lodge server`);
  if (theirs !== io.version)
    throw new RunnerError(
      `the server at ${url} runs lodge ${oneLine(theirs)} and this runner is lodge ${io.version}; use the same version`,
    );
  let answer: unknown;
  try {
    answer = await response.json();
  } catch {
    throw new RunnerError(`${url} answered something other than JSON`);
  }
  const malformed = new RunnerError(`${url} answered something other than a machine registration`);
  if (!isObject(answer)) throw malformed;
  const { result, error } = answer;
  if (response.status !== 200) {
    if (!isObject(error) || typeof error["message"] !== "string") throw malformed;
    throw new RunnerError(`${oneLine(error["message"])}; ask for a new code on the lodge page`);
  }
  if (!isObject(result) || !isObject(result["machine"])) throw malformed;
  const machine = result["machine"]["id"];
  const token = result["token"];
  if (typeof machine !== "string" || !isMachineId(machine)) throw malformed;
  if (typeof token !== "string" || !isMachineToken(token)) throw malformed;
  return { machine, token };
}
// Exchanges a machine code for the machine token and writes it to the config at `path`,
// keeping an earlier config's projects, agents, and limit. Answers the machine ID.
export async function register(
  path: string,
  url: string,
  code: string,
  io: RegisterIo,
): Promise<{ readonly server: string; readonly machine: string }> {
  const server = serverUrl(url);
  if (server === null)
    throw new RunnerError(
      "the server URL must be https, or http on this machine (localhost, 127.0.0.1, or [::1]), with no path",
    );
  const earlier = existing(path);
  const { machine, token } = await exchange(server, code, io);
  writeConfig(path, {
    server,
    machine,
    token,
    projects: earlier?.projects ?? {},
    agents: earlier?.agents ?? { "claude-code": { executable: ["claude"], mode: "default" } },
    limit: earlier?.limit ?? DEFAULT_LIMIT,
  });
  return { server, machine };
}
