import type { Declaration } from "./args.ts";
import type { VerbGroup } from "./verbs.ts";

export type TaskCommand = { readonly kind: "task" } & (
  | {
      readonly verb: "new";
      readonly title: string;
      readonly taskKind: "plan" | "task";
      readonly parent: string | null;
      readonly assignee: string | null;
      readonly step: string;
      readonly builtFrom: string | null;
      readonly file: string | null;
    }
  | { readonly verb: "show" | "done"; readonly id: string }
  | { readonly verb: "list" }
  | { readonly verb: "assign"; readonly id: string; readonly assignee: string | null }
  | { readonly verb: "step"; readonly id: string; readonly step: string }
  | { readonly verb: "built-from"; readonly id: string; readonly builtFrom: string | null }
  | {
      readonly verb: "reopen";
      readonly id: string;
      readonly file: string;
      readonly where: string | null;
      readonly when: string | null;
    }
);
type Action = Declaration["actions"][number];
function positional(name: string, metavar: string, required = true): Action {
  return { name, options: [], metavar, nargs: null, required, choices: null, default: null };
}
function option(name: string, metavar: string, choices: readonly string[] | null = null): Action {
  const flag = `--${name.replaceAll("_", "-")}`;
  return { name, options: [flag], metavar, nargs: null, required: false, choices, default: null };
}
function flag(name: string): Action {
  return {
    name,
    options: [`--${name}`],
    metavar: "",
    nargs: 0,
    required: false,
    choices: null,
    default: false,
  };
}
function verb(
  usage: string,
  summary: string,
  actions: readonly Action[],
  lines: readonly string[],
): Declaration & { readonly summary: string } {
  const head = `usage: lodge task ${usage}\n`;
  const help = `${head}\n${summary}\n\noptions:\n  -h, --help            show this help message and exit\n${lines.map((l) => `  ${l}\n`).join("")}`;
  return { usage: head, help, summary, actions };
}
const TASK = "TASK                  the task's ID, k- and six characters";
export const TASKS: VerbGroup<TaskCommand> = {
  summary: "tasks of the project: plans and the tasks inside them, one level deep",
  verbs: {
    new: verb(
      "new [-h] [--kind {plan,task}] [--parent PLAN] [--assignee PERSON] [--step STEP] [--built-from ARTEFACT] [--text FILE] TITLE",
      "create a task, or a plan with --kind plan",
      [
        positional("title", "TITLE"),
        option("kind", "{plan,task}", ["plan", "task"]),
        option("parent", "PLAN"),
        option("assignee", "PERSON"),
        option("step", "STEP"),
        option("built_from", "ARTEFACT"),
        option("text", "FILE"),
      ],
      [
        "TITLE                 one line",
        "--kind {plan,task}    a plan holds tasks; the default is task",
        "--parent PLAN         the plan this task belongs to",
        "--assignee PERSON     a person of the project",
        "--step STEP           where the task stands, in free text",
        "--built-from ARTEFACT the artefact this task is built from, a- and six characters",
        "--text FILE           the task's text, read from FILE",
      ],
    ),
    show: verb(
      "show [-h] TASK",
      "show one task, and the tasks of a plan",
      [positional("id", "TASK")],
      [TASK],
    ),
    list: verb("list [-h]", "list the tasks, each plan with its tasks", [], []),
    assign: verb(
      "assign [-h] [--nobody] TASK [PERSON]",
      "assign a task to a person of the project, or to nobody",
      [positional("id", "TASK"), positional("person", "PERSON", false), flag("nobody")],
      [
        TASK,
        "PERSON                a person of the project",
        "--nobody              take the assignment away",
      ],
    ),
    step: verb(
      "step [-h] TASK STEP",
      "set where a task stands",
      [positional("id", "TASK"), positional("step", "STEP")],
      [TASK, "STEP                  one line of free text"],
    ),
    "built-from": verb(
      "built-from [-h] [--none] TASK [ARTEFACT]",
      "set the artefact a task is built from, or none",
      [positional("id", "TASK"), positional("artefact", "ARTEFACT", false), flag("none")],
      [TASK, "ARTEFACT              a- and six characters", "--none                clear it"],
    ),
    done: verb("done [-h] TASK", "mark a task done", [positional("id", "TASK")], [TASK]),
    reopen: verb(
      "reopen [-h] [--where WHERE] [--when WHEN] TASK FILE",
      "send a done task back, with the reason in FILE; a person's act",
      [
        positional("id", "TASK"),
        positional("file", "FILE"),
        option("where", "WHERE"),
        option("when", "WHEN"),
      ],
      [
        TASK,
        "FILE                  the reason",
        "--where WHERE         where the person's words were said",
        "--when WHEN           when the person's words were said",
      ],
    ),
  },
  command(name, a) {
    const text = (key: string) => a[key] as string;
    const nullable = (key: string) => (a[key] ?? null) as string | null;
    const id = text("id");
    switch (name) {
      case "new":
        return {
          kind: "task",
          verb: name,
          title: text("title"),
          taskKind: (nullable("kind") ?? "task") as "plan" | "task",
          parent: nullable("parent"),
          assignee: nullable("assignee"),
          step: nullable("step") ?? "",
          builtFrom: nullable("built_from"),
          file: nullable("text"),
        };
      case "show":
      case "done":
        return { kind: "task", verb: name, id };
      case "list":
        return { kind: "task", verb: name };
      case "assign":
        if ((nullable("person") === null) === !a["nobody"]) return "name a PERSON or give --nobody";
        return { kind: "task", verb: name, id, assignee: nullable("person") };
      case "step":
        return { kind: "task", verb: name, id, step: text("step") };
      case "built-from":
        if ((nullable("artefact") === null) === !a["none"])
          return "name an ARTEFACT or give --none";
        return { kind: "task", verb: name, id, builtFrom: nullable("artefact") };
      default:
        return {
          kind: "task",
          verb: "reopen",
          id,
          file: text("file"),
          where: nullable("where"),
          when: nullable("when"),
        };
    }
  },
};
