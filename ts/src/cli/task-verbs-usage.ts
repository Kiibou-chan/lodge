import type { TaskFlags } from "#app";
import { oneLine, type UsageTotal } from "#core";
import type { Call } from "./client.ts";
import { positional, verb } from "./verbs.ts";

export type UsageCommand = { readonly kind: "task" } & (
  | { readonly verb: "usage"; readonly id: string }
  | { readonly verb: "flags"; readonly id: string | null }
);
export const USAGE_VERBS = {
  usage: verb(
    "task",
    "usage [-h] TASK",
    "show token usage by step and entry",
    [positional("id", "TASK")],
    ["TASK                  the task's ID"],
  ),
  flags: verb(
    "task",
    "flags [-h] [TASK]",
    "show silent sessions and third fix rounds",
    [positional("id", "TASK", false)],
    ["TASK                  one task, or the whole project when left out"],
  ),
};
export function usageCommand(
  name: string,
  values: Readonly<Record<string, unknown>>,
): UsageCommand {
  return name === "usage"
    ? { kind: "task", verb: name, id: values["id"] as string }
    : { kind: "task", verb: "flags", id: (values["id"] ?? null) as string | null };
}
export async function runUsage(
  command: UsageCommand,
  call: Call,
  out: (text: string) => void,
): Promise<number> {
  if (command.verb === "usage") {
    const rows = (await call("task-usage", { id: command.id })) as readonly UsageTotal[];
    const lines = rows.map((row) => {
      const c = row.counts;
      const place = row.step === "" ? "no step" : `${oneLine(row.step)} · entry ${row.entry}`;
      return `${place} · input ${c.input} · output ${c.output} · cache read ${c.cacheRead} · cache write ${c.cacheWrite} · unknown reports ${row.unknownReports} · unstamped reports ${row.unstamped}`;
    });
    out(`${lines.join("\n") || "no usage reports"}\n`);
  } else {
    const rows = (await call(
      "task-flags",
      command.id === null ? {} : { id: command.id },
    )) as readonly TaskFlags[];
    const lines = rows.flatMap((row) =>
      row.flags.map(
        (flag) =>
          `${oneLine(row.task)} · ${
            flag.kind === "fix-round"
              ? `${oneLine(flag.step)} · fix round ${flag.round}`
              : `${oneLine(flag.run)} · silent since ${oneLine(flag.since)}`
          }`,
      ),
    );
    out(`${lines.join("\n") || "no flags"}\n`);
  }
  return 0;
}
