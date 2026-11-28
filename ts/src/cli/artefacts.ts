import { basename } from "node:path";
import {
  type Artefact,
  type ArtefactAdded,
  type ArtefactGot,
  type ArtefactListed,
  type ArtefactVersion,
  MAX_ARTEFACT_BYTES,
} from "#app";
import { oneLine } from "#core";
import type { Call } from "./client.ts";
import { CliError } from "./errors.ts";
import { fileFailure, readBytes } from "./files.ts";
import type { ArtefactCommand } from "./grammar-artefacts.ts";

export type WriteBytes = (path: string | null, bytes: Uint8Array) => void;
function artefactLine({ id, kind, name, task, versions }: Artefact): string {
  const count = `${versions.length} version${versions.length === 1 ? "" : "s"}`;
  return `${id} · ${oneLine(kind)} · ${oneLine(name)} · on ${task} · ${count}`;
}
function versionLine(v: ArtefactVersion): string {
  return `  version ${v.version} · ${v.size} bytes · ${oneLine(v.mediaType)} · by ${oneLine(v.by)} at ${v.at} · sha256 ${v.sha256}`;
}
function findingsLine({ findings }: NonNullable<ArtefactAdded["review"]>): string {
  const count = (severity: string) => findings.filter((f) => f.severity === severity).length;
  return `  findings: ${count("blocking")} blocking, ${count("important")} important, ${count("minor")} minor`;
}
export async function runArtefact(
  command: ArtefactCommand,
  call: Call,
  out: (text: string) => void,
  write: WriteBytes,
  local: (name: string) => string,
  terminal: boolean,
): Promise<number> {
  const print = (text: string) => out(`${text}\n`);
  switch (command.verb) {
    case "add": {
      const bytes = await readBytes(local(command.file), MAX_ARTEFACT_BYTES);
      const { artefact, version, review } = (await call("artefact-add", {
        task: command.task,
        name: command.name ?? basename(command.file),
        kind: command.artefactKind,
        mediaType: command.mediaType,
        bytes: Buffer.from(bytes).toString("base64"),
      })) as ArtefactAdded;
      const lines = [`added ${artefactLine(artefact)}`, versionLine(version)];
      print((review ? [...lines, findingsLine(review)] : lines).join("\n"));
      break;
    }
    case "list": {
      const { items } = (await call("artefact-list", { task: command.task })) as ArtefactListed;
      print(items.length ? items.map(artefactLine).join("\n") : "no artefacts");
      break;
    }
    case "show": {
      const artefact = (await call("artefact-show", { id: command.id })) as Artefact;
      print([artefactLine(artefact), ...artefact.versions.map(versionLine)].join("\n"));
      break;
    }
    case "get": {
      if (command.out === null && terminal)
        throw new CliError(
          "standard output is a terminal; name a file with --out, or redirect standard output",
        );
      const got = (await call("artefact-get", {
        id: command.id,
        version: command.version,
      })) as Omit<ArtefactGot, "bytes"> & { readonly bytes: string };
      const bytes = new Uint8Array(Buffer.from(got.bytes, "base64"));
      const sha256 = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
      if (sha256 !== got.version.sha256)
        throw new CliError(
          `${got.artefact.id} version ${got.version.version} came back with sha256 ${sha256}, not the recorded ${got.version.sha256}; nothing was written`,
        );
      const path = command.out === null ? null : local(command.out);
      try {
        write(path, bytes);
      } catch (error) {
        if (
          error !== null &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "EEXIST"
        )
          throw new CliError(`${path} exists already; get writes only a new file, so name another`);
        throw fileFailure(path ?? "standard output", error, "written");
      }
      if (path !== null)
        print(
          `wrote version ${got.version.version} of ${got.artefact.id}, ${bytes.length} bytes, to ${command.out}`,
        );
      break;
    }
  }
  return 0;
}
