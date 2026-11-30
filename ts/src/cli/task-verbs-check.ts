import type { checkTask } from "#app";
import { oneLine } from "#core";
import type { Call } from "./client.ts";
import { positional, verb } from "./verbs.ts";

export type CheckCommand = { readonly kind: "task"; readonly verb: "check"; readonly id: string };
export const CHECK_VERBS = {
  check: verb(
    "task",
    "check [-h] TASK",
    "check the current step's checklist against repository facts",
    [positional("id", "TASK")],
    ["TASK                  the task's ID"],
  ),
};
export async function runCheck(
  command: CheckCommand,
  call: Call,
  out: (text: string) => void,
): Promise<number> {
  const result = (await call("task-check", { id: command.id })) as Awaited<
    ReturnType<typeof checkTask>
  >;
  const lines = result.checks.map(
    (c) =>
      `${oneLine(c.item)} · ${c.kind}: ${c.outcome} · ${oneLine(c.reason)} · settings ${c.settings}`,
  );
  out(`${lines.join("\n") || "no checklist checks"}\nsettled: ${result.settled}\n`);
  return 0;
}
