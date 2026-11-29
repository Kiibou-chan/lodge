import { option, positional, type VerbGroup, verb } from "./verbs.ts";

export interface WorkflowCommand {
  readonly kind: "workflow";
  readonly verb: string;
  readonly workflowKind: "plan" | "task";
  readonly file: string | null;
  readonly map: readonly string[];
  readonly by: string | null;
  readonly words: string | null;
  readonly repository: string | null;
  readonly remote: string | null;
  readonly base: string | null;
  readonly silentAfter: number | null;
  readonly task: string;
  readonly role: string;
  readonly as: string | null;
  readonly depth: number | null;
}
const attribution = [option("by", "P"), option("words", "W")];
const maps = { ...option("map", "old=new"), nargs: "append", default: [] };
const kind = {
  ...positional("workflow_kind", "plan|task", false),
  choices: ["plan", "task"],
  default: "plan",
};
const file = positional("file", "file", false);
const count = (name: string) => ({
  ...option(name, "N"),
  convert: (text: string) => {
    if (!/^[0-9]+$/u.test(text) || !Number.isSafeInteger(Number(text)))
      throw new Error(`${name} is a whole number`);
    return Number(text);
  },
});
const make = (usage: string, summary: string, actions: Parameters<typeof verb>[3]) =>
  verb("workflow", usage, summary, actions, []);
export const WORKFLOW: VerbGroup<WorkflowCommand> = {
  summary: "workflow documents, settings, and start rules of the project",
  verbs: {
    show: make("show [-h] [plan|task]", "show the current workflow document", [kind]),
    history: make("history [-h] [plan|task]", "show workflow versions and their writers", [kind]),
    set: make("set [-h] file --by P --words W", "relay a workflow change for approval", [
      positional("file", "file"),
      ...attribution,
    ]),
    adopt: make(
      "adopt [-h] [file] [--map old=new]... --by P --words W",
      "adopt a workflow, or both defaults",
      [file, maps, ...attribution],
    ),
    settings: make(
      "settings [-h] [--repository PATH] [--remote R] [--base B] [--silent-after MIN] [--by P --words W]",
      "show or relay changes to the process settings",
      [
        option("repository", "PATH"),
        option("remote", "R"),
        option("base", "B"),
        count("silent_after"),
        ...attribution,
      ],
    ),
    "may-start": make(
      "may-start [-h] task role [--as ROLE] [--depth N]",
      "check the workflow start rules",
      [
        positional("task", "task"),
        positional("role", "role"),
        option("as", "ROLE"),
        count("depth"),
      ],
    ),
  },
  command(verb, a) {
    const changed =
      verb === "set" ||
      verb === "adopt" ||
      (verb === "settings" &&
        ["repository", "remote", "base", "silent_after"].some((key) => a[key] !== null));
    if (changed && (!a["by"] || !a["words"])) return "a change needs --by P and --words W";
    const map = a["map"] as string[] | undefined;
    if (map?.some((m) => !/^[^=]+=[^=]+$/u.test(m))) return "--map is old=new";
    return {
      kind: "workflow",
      verb,
      workflowKind: a["workflow_kind"] as "plan" | "task",
      file: a["file"] as string | null,
      map: map ?? [],
      by: a["by"] as string | null,
      words: a["words"] as string | null,
      repository: a["repository"] as string | null,
      remote: a["remote"] as string | null,
      base: a["base"] as string | null,
      silentAfter: a["silent_after"] as number | null,
      task: a["task"] as string,
      role: a["role"] as string,
      as: a["as"] as string | null,
      depth: (a["depth"] as number | null) ?? null,
    };
  },
};
