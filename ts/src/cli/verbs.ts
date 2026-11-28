import { pyRepr } from "#core";
import { argumentsOf, type Declaration, type Exit, exit, usageError } from "./args.ts";

type Action = Declaration["actions"][number];
export function positional(name: string, metavar: string, required = true): Action {
  return { name, options: [], metavar, nargs: null, required, choices: null, default: null };
}
export function option(
  name: string,
  metavar: string,
  choices: readonly string[] | null = null,
): Action {
  const flag = `--${name.replaceAll("_", "-")}`;
  return { name, options: [flag], metavar, nargs: null, required: false, choices, default: null };
}
export function flag(name: string): Action {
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
// A verb's declaration under `lodge <group>`, its help made from the given option lines.
export function verb(
  group: string,
  usage: string,
  summary: string,
  actions: readonly Action[],
  lines: readonly string[],
): Declaration & { readonly summary: string } {
  const head = `usage: lodge ${group} ${usage}\n`;
  const help = `${head}\n${summary}\n\noptions:\n  -h, --help            show this help message and exit\n${lines.map((l) => `  ${l}\n`).join("")}`;
  return { usage: head, help, summary, actions };
}
// A command with verbs, such as `lodge task new`: each verb has its own declaration, and command
// turns a verb's parsed values into the command or a usage error.
export interface VerbGroup<C> {
  readonly summary: string;
  readonly verbs: Readonly<Record<string, Declaration & { readonly summary: string }>>;
  readonly command: (verb: string, values: Readonly<Record<string, unknown>>) => C | string;
}
const COLUMN = 14;
function groupHelp(name: string, group: VerbGroup<unknown>): string {
  const lines = Object.entries(group.verbs).map(
    ([verb, decl]) => `    ${verb.padEnd(COLUMN - 5)} ${decl.summary}`,
  );
  return `usage: lodge ${name} [-h] VERB ...\n\n${group.summary}\n\noptions:\n  -h, --help  show this help message and exit\n\nverbs:\n  VERB\n${lines.join("\n")}\n`;
}
export function parseVerbs<C>(
  argv: readonly string[],
  name: string,
  group: VerbGroup<C>,
  extras: readonly string[],
): C | Exit {
  const usage = `usage: lodge ${name} [-h] VERB ...\n`;
  const first = argv[0];
  if (first === "-h" || first === "--help") return exit(0, groupHelp(name, group));
  if (first === undefined || first.startsWith("-"))
    return usageError("the following arguments are required: VERB", name, usage);
  const decl = Object.hasOwn(group.verbs, first) ? group.verbs[first] : undefined;
  if (!decl)
    return usageError(
      `argument VERB: invalid choice: ${pyRepr(first)} (choose from ${Object.keys(group.verbs).join(", ")})`,
      name,
      usage,
    );
  const parsed = argumentsOf(argv.slice(1), `${name} ${first}`, decl, extras);
  if (parsed.kind === "exit") return parsed;
  const command = group.command(first, parsed.values);
  return typeof command === "string"
    ? usageError(command, `${name} ${first}`, decl.usage)
    : command;
}
