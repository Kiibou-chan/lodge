import { closeSync, fstatSync, openSync, readFileSync, statSync } from "node:fs";
import { artefactSizeProblem } from "#app";
import { CliError } from "./errors.ts";

export function fileFailure(path: string, error: unknown, verb = "read"): CliError {
  const message = error instanceof Error ? error.message : String(error);
  const code = error !== null && typeof error === "object" && "code" in error ? error.code : null;
  const descriptions: Record<string, string> = {
    EISDIR: "Is a directory",
    ENOENT: "No such file or directory",
    EACCES: "Permission denied",
    EPERM: "Operation not permitted",
  };
  const description =
    (typeof code === "string" ? descriptions[code] : undefined) ??
    message.split(",")[0]?.replace(/^[A-Z]+: /u, "") ??
    message;
  const reason = description.charAt(0).toUpperCase() + description.slice(1);
  return new CliError(`${path}: cannot be ${verb}: ${reason.replace(/[\r\n]+/gu, " ")}`);
}
// Reads at most most + 1 bytes, and only from a regular file.
export async function readBytes(path: string, most: number): Promise<Uint8Array> {
  let bytes: Uint8Array;
  try {
    const stat = statSync(path);
    if (!stat.isFile()) throw new CliError(`${path}: not a regular file`);
    if (stat.size > most) throw new CliError(`${path}: ${artefactSizeProblem(stat.size)}`);
    bytes = new Uint8Array(
      await Bun.file(path)
        .slice(0, most + 1)
        .arrayBuffer(),
    );
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw fileFailure(path, error);
  }
  if (bytes.length > most) throw new CliError(`${path}: ${artefactSizeProblem(bytes.length)}`);
  return bytes;
}
function decoded(path: string, bytes: Uint8Array, notUtf8: string): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new CliError(`${path}: ${notUtf8}`);
  }
}
export function readExact(path: string, notUtf8: string): string {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw fileFailure(path, error);
  }
  return decoded(path, bytes, notUtf8);
}
// Reads a file only if it is a regular one, null when there is none; the opened file is checked
// again, so a swap after the check is refused. A FIFO swapped in between the check and the open
// blocks the open.
export function readRegular(path: string, notUtf8: string): string | null {
  let bytes: Uint8Array;
  try {
    const found = statSync(path, { throwIfNoEntry: false });
    if (found === undefined) return null;
    if (found.isDirectory()) throw new CliError(`${path}: cannot be read: Is a directory`);
    if (!found.isFile()) throw new CliError(`${path}: cannot be read: Not a regular file`);
    const fd = openSync(path, "r");
    try {
      const opened = fstatSync(fd);
      if (!opened.isFile() || opened.dev !== found.dev || opened.ino !== found.ino)
        throw new CliError(`${path}: cannot be read: Not a regular file`);
      bytes = readFileSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw fileFailure(path, error);
  }
  return decoded(path, bytes, notUtf8);
}
export function readDraft(path: string): string {
  return readExact(path, "not UTF-8 text").replace(/\r\n?/gu, "\n");
}
