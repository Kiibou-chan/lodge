import { constants, readFileSync, statSync } from "node:fs";
import { CliError } from "./errors.ts";

function cannotRead(path: string, error: unknown): CliError {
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
  return new CliError(`${path}: cannot be read: ${reason.replace(/[\r\n]+/gu, " ")}`);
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
    throw cannotRead(path, error);
  }
  return decoded(path, bytes, notUtf8);
}
// Reads a file only if it is a regular one, null when there is none; opened without blocking, so
// a FIFO swapped in after the check reads as empty rather than waiting for a writer.
export function readRegular(path: string, notUtf8: string): string | null {
  let bytes: Uint8Array;
  try {
    const found = statSync(path, { throwIfNoEntry: false });
    if (found === undefined) return null;
    if (found.isDirectory()) throw new CliError(`${path}: cannot be read: Is a directory`);
    if (!found.isFile()) throw new CliError(`${path}: cannot be read: Not a regular file`);
    bytes = readFileSync(path, { flag: constants.O_RDONLY | constants.O_NONBLOCK });
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw cannotRead(path, error);
  }
  return decoded(path, bytes, notUtf8);
}
export function readDraft(path: string): string {
  return readExact(path, "not UTF-8 text").replace(/\r\n?/gu, "\n");
}
