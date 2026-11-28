import { ArtefactKind } from "#app";
import { option, positional, type VerbGroup, verb } from "./verbs.ts";

export type ArtefactCommand = { readonly kind: "artefact" } & (
  | {
      readonly verb: "add";
      readonly task: string;
      readonly file: string;
      readonly name: string | null;
      readonly artefactKind: ArtefactKind | null;
      readonly mediaType: string | null;
    }
  | { readonly verb: "list"; readonly task: string | null }
  | { readonly verb: "show"; readonly id: string }
  | {
      readonly verb: "get";
      readonly id: string;
      readonly version: number | null;
      readonly out: string | null;
    }
);
const ARTEFACT = "ARTEFACT              the artefact's ID, a- and six characters";
const KINDS = Object.values(ArtefactKind);
export const ARTEFACTS: VerbGroup<ArtefactCommand> = {
  summary: "artefacts of tasks: files such as mocks, reports, and reviews, each upload a version",
  verbs: {
    add: verb(
      "artefact",
      "add [-h] [--name NAME] [--kind KIND] [--type TYPE] TASK FILE",
      "upload FILE to a task: a new artefact, or the next version of the task's artefact of that name",
      [
        positional("task", "TASK"),
        positional("file", "FILE"),
        option("name", "NAME"),
        option("kind", "KIND", KINDS),
        option("type", "TYPE"),
      ],
      [
        "TASK                  the task's ID, k- and six characters",
        "FILE                  the file to upload, up to 6000000 bytes",
        "--name NAME           the artefact's name; the default is FILE's own name",
        `--kind KIND           ${KINDS.join(", ")}; the default is other`,
        "--type TYPE           a media type, only a label, such as text/html",
      ],
    ),
    list: verb(
      "artefact",
      "list [-h] [TASK]",
      "list the artefacts, or those of one task",
      [positional("task", "TASK", false)],
      ["TASK                  the task's ID, k- and six characters"],
    ),
    show: verb(
      "artefact",
      "show [-h] ARTEFACT",
      "show an artefact and its versions",
      [positional("id", "ARTEFACT")],
      [ARTEFACT],
    ),
    get: verb(
      "artefact",
      "get [-h] [--version N] [--out FILE] ARTEFACT",
      "write a version's bytes to FILE, or else to standard output",
      [positional("id", "ARTEFACT"), option("version", "N"), option("out", "FILE")],
      [
        ARTEFACT,
        "--version N           the version; the default is the latest",
        "--out FILE            a new file to write; an existing one is refused; without it,",
        "                      standard output, which is refused when it is a terminal",
      ],
    ),
  },
  command(name, a) {
    const nullable = (key: string) => (a[key] ?? null) as string | null;
    switch (name) {
      case "add":
        return {
          kind: "artefact",
          verb: name,
          task: a["task"] as string,
          file: a["file"] as string,
          name: nullable("name"),
          artefactKind: nullable("kind") as ArtefactKind | null,
          mediaType: nullable("type"),
        };
      case "list":
        return { kind: "artefact", verb: name, task: nullable("task") };
      case "show":
        return { kind: "artefact", verb: name, id: a["id"] as string };
      default: {
        const version = nullable("version");
        if (version !== null && !/^[1-9][0-9]*$/u.test(version))
          return "--version takes a whole number from 1";
        return {
          kind: "artefact",
          verb: "get",
          id: a["id"] as string,
          version: version === null ? null : Number(version),
          out: nullable("out"),
        };
      }
    }
  },
};
