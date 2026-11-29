import { type Actor, ArtefactKind, ProjectArtefacts, settleTask } from "#app";
import type { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import type { ApiOptions } from "./options.ts";

export const ARTEFACT_FIELDS: Readonly<Record<string, readonly string[]>> = {
  "artefact-add": ["task", "name", "kind", "mediaType", "bytes"],
  "artefact-list": ["task"],
  "artefact-show": ["id"],
  "artefact-get": ["id", "version"],
};
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/u;
export function isArtefactOperation(operation: string): boolean {
  return Object.hasOwn(ARTEFACT_FIELDS, operation);
}
function bytesOf(args: Args): Uint8Array {
  const text = args.body["bytes"];
  if (typeof text !== "string" || text.length % 4 !== 0 || !BASE64.test(text))
    args.fail("bytes", "base64 text");
  return new Uint8Array(Buffer.from(text, "base64"));
}
function versionOf(args: Args): number | null {
  const v = args.body["version"] ?? null;
  if (v !== null && (typeof v !== "number" || !Number.isInteger(v) || v < 1))
    args.fail("version", "a whole number from 1 or null");
  return v;
}
// Bytes go out only as base64 inside this JSON answer, never under a media type of their own.
export async function artefactOperation(
  options: ApiOptions,
  args: Args,
  project: string,
  actor: Actor,
): Promise<unknown> {
  const artefacts = new ProjectArtefacts(
    options.artefacts,
    options.tasks,
    { entropy: () => options.random(8) },
    project,
    actor,
  );
  switch (args.operation) {
    case "artefact-add": {
      const kinds = Object.values(ArtefactKind);
      const added = await artefacts.add({
        task: args.string("task"),
        name: args.string("name"),
        kind: args.body["kind"] == null ? null : args.choice("kind", kinds),
        mediaType: args.nullable("mediaType"),
        bytes: bytesOf(args),
      });
      return {
        ...added,
        settled:
          added.review === null ? "stay" : await settleTask(options, project, added.artefact.task),
      };
    }
    case "artefact-list":
      return artefacts.list(args.nullable("task"));
    case "artefact-show":
      return artefacts.show(args.string("id"));
    case "artefact-get": {
      const { artefact, version, bytes } = await artefacts.get(args.string("id"), versionOf(args));
      return { artefact, version, bytes: Buffer.from(bytes).toString("base64") };
    }
    default:
      throw new ApiError("not-found", `no operation named ${args.operation}`);
  }
}
