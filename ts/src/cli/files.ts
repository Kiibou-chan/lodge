import { readFileSync, statSync } from "node:fs";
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
export function readBytes(path: string, most: number): Uint8Array {
  try {
    const size = statSync(path).size;
    if (size > most) throw new CliError(`${path}: ${artefactSizeProblem(size)}`);
    return new Uint8Array(readFileSync(path));
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw fileFailure(path, error);
  }
}
export function readExact(path: string, notUtf8: string): string {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw fileFailure(path, error);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new CliError(`${path}: ${notUtf8}`);
  }
}
export function readDraft(path: string): string {
  return readExact(path, "not UTF-8 text").replace(/\r\n?/gu, "\n");
}
