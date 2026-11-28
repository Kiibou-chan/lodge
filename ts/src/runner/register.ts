import { isMachineId, oneLine, serverUrl } from "#core";
import {
  DEFAULT_LIMIT,
  isMachineToken,
  isObject,
  type RunnerConfig,
  RunnerError,
} from "./config.ts";
import { checkWritable, NoConfig, readConfig, writeConfig } from "./config-file.ts";

export interface RegisterIo {
  readonly fetch: typeof fetch;
  readonly version: string;
  // The first line of standard input, after a prompt on a terminal.
  readonly readCode: () => Promise<string>;
  // The absolute path of an executable found on PATH, or null.
  readonly which: (name: string) => string | null;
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
  if (theirs === null)
    throw new RunnerError(
      `${url} does not answer as a lodge server; check the server URL on the lodge page`,
    );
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
async function codeOf(io: RegisterIo): Promise<string> {
  const code = ((await io.readCode()).split("\n")[0] ?? "").trim();
  if (code === "")
    throw new RunnerError("no machine code on standard input; paste the code from the lodge page");
  return code;
}
// Reads a machine code from standard input, exchanges it for the machine token, and writes the
// token to the config at `path`, keeping an earlier config's projects, agents, and limit.
export async function register(
  path: string,
  url: string,
  io: RegisterIo,
): Promise<{
  readonly server: string;
  readonly machine: string;
  readonly replaced: { readonly server: string; readonly machine: string } | null;
}> {
  const server = serverUrl(url);
  if (server === null)
    throw new RunnerError(
      "the server URL must be https, or http on this machine (localhost, 127.0.0.1, or [::1]), with no path",
    );
  const earlier = existing(path);
  checkWritable(path);
  const { machine, token } = await exchange(server, await codeOf(io), io);
  const claude = earlier === null ? io.which("claude") : null;
  try {
    writeConfig(path, {
      server,
      machine,
      token,
      projects: earlier?.projects ?? {},
      agents:
        earlier?.agents ??
        (claude === null ? {} : { "claude-code": { executable: [claude], mode: "default" } }),
      limit: earlier?.limit ?? DEFAULT_LIMIT,
    });
  } catch (error) {
    if (!(error instanceof Error && "code" in error)) throw error;
    throw new RunnerError(
      `registered ${machine} but could not write ${path}; revoke ${machine} on the lodge page and register again`,
    );
  }
  return {
    server,
    machine,
    replaced: earlier === null ? null : { server: earlier.server, machine: earlier.machine },
  };
}
