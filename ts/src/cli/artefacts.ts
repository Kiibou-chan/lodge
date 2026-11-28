import { basename } from "node:path";
import {
  type Artefact,
  type ArtefactAdded,
  type ArtefactGot,
  type ArtefactListed,
  type ArtefactVersion,
  MAX_ARTEFACT_BYTES,
} from "#app";
import type { Call } from "./client.ts";
import { fileFailure, readBytes } from "./files.ts";
import type { ArtefactCommand } from "./grammar-artefacts.ts";

export type WriteBytes = (path: string | null, bytes: Uint8Array) => void;
function artefactLine({ id, kind, name, task, versions }: Artefact): string {
  const count = `${versions.length} version${versions.length === 1 ? "" : "s"}`;
  return `${id} · ${kind} · ${name} · on ${task} · ${count}`;
}
function versionLine(v: ArtefactVersion): string {
  return `  version ${v.version} · ${v.size} bytes · ${v.mediaType} · by ${v.by} at ${v.at} · sha256 ${v.sha256}`;
}
export async function runArtefact(
  command: ArtefactCommand,
  call: Call,
  out: (text: string) => void,
  write: WriteBytes,
  local: (name: string) => string,
): Promise<number> {
  const print = (text: string) => out(`${text}\n`);
  switch (command.verb) {
    case "add": {
      const bytes = readBytes(local(command.file), MAX_ARTEFACT_BYTES);
      const { artefact, version } = (await call("artefact-add", {
        task: command.task,
        name: command.name ?? basename(command.file),
        kind: command.artefactKind,
        mediaType: command.mediaType,
        bytes: Buffer.from(bytes).toString("base64"),
      })) as ArtefactAdded;
      print(`added ${artefactLine(artefact)}\n${versionLine(version)}`);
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
      const got = (await call("artefact-get", {
        id: command.id,
        version: command.version,
      })) as Omit<ArtefactGot, "bytes"> & { readonly bytes: string };
      const bytes = new Uint8Array(Buffer.from(got.bytes, "base64"));
      const path = command.out === null ? null : local(command.out);
      try {
        write(path, bytes);
      } catch (error) {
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
