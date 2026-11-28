import {
  chmodSync,
  closeSync,
  constants,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { dirname } from "node:path";
import { configText, parseConfig, type RunnerConfig, RunnerError } from "./config.ts";

export class NoConfig extends RunnerError {}

function code(error: unknown): string | undefined {
  return error instanceof Error && "code" in error ? String(error.code) : undefined;
}
function opened(path: string): number {
  try {
    return openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (error) {
    const why = code(error);
    if (why === "ENOENT")
      throw new NoConfig(
        `no runner config at ${path}; register this machine with lodge runner register <server-url>`,
      );
    if (why === "ELOOP") throw new RunnerError(`${path} is not a regular file`);
    throw new RunnerError(`${path} cannot be read: ${why ?? "unknown error"}`);
  }
}
// Refuses a file that is not regular, belongs to another user, or is open to group or others.
export function readConfig(path: string, owner = process.getuid?.() ?? -1): RunnerConfig {
  const fd = opened(path);
  let text: string;
  try {
    const found = fstatSync(fd);
    if (!found.isFile()) throw new RunnerError(`${path} is not a regular file`);
    if (found.uid !== owner)
      throw new RunnerError(
        `${path} belongs to another user; write it again with lodge runner register`,
      );
    if ((found.mode & 0o077) !== 0)
      throw new RunnerError(`${path} can be read or written by other users; run chmod 600 ${path}`);
    text = readFileSync(fd, "utf8");
  } finally {
    closeSync(fd);
  }
  try {
    return parseConfig(text);
  } catch (error) {
    if (!(error instanceof RunnerError)) throw error;
    throw new RunnerError(error.message.replace(/^runner\.json:/u, `${path}:`));
  }
}
// Creates the config's folder at 0700 and a fresh 0600 file beside the config.
function temporaryBeside(path: string): { readonly temporary: string; readonly fd: number } {
  const folder = dirname(path);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  chmodSync(folder, 0o700);
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const temporary = `${path}.${suffix}.tmp`;
  return { temporary, fd: openSync(temporary, "wx", 0o600) };
}
// Refuses a config folder that cannot be created, narrowed, or written.
export function checkWritable(path: string): void {
  let made: { readonly temporary: string; readonly fd: number };
  try {
    made = temporaryBeside(path);
  } catch (error) {
    const why = code(error);
    if (why === undefined) throw error;
    throw new RunnerError(
      `${dirname(path)} cannot hold the runner config (${why}); make it writable, or set XDG_CONFIG_HOME to another folder`,
    );
  }
  closeSync(made.fd);
  unlinkSync(made.temporary);
}
export function writeConfig(path: string, config: RunnerConfig): void {
  const { temporary, fd } = temporaryBeside(path);
  try {
    try {
      writeSync(fd, configText(config));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temporary, path);
  } catch (error) {
    try {
      unlinkSync(temporary);
    } catch {}
    throw error;
  }
}
// A cloud follow-up's working folder: made private, and refused unless it is a folder with nothing
// in it.
export function emptyFolder(folder: string): void {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (!lstatSync(folder).isDirectory()) throw new Error("the follow-up folder is not a folder");
  chmodSync(folder, 0o700);
  if (readdirSync(folder).length > 0) throw new Error("the follow-up folder is not empty");
}
