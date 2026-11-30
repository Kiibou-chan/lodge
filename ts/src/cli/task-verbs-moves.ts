import { oneLine } from "#core";
import type { Call } from "./client.ts";
import { option, positional, verb } from "./verbs.ts";

export interface MoveCommand {
  readonly kind: "task";
  readonly verb: "go" | "back";
  readonly id: string;
  readonly by: string;
  readonly words: string;
  readonly target: string | null;
  readonly reason: string | null;
}
const said = [option("by", "PERSON"), option("words", "WORDS")];
const lines = [
  "TASK                  the task's ID",
  "--by PERSON           whose words the agent relays",
  "--words WORDS         her words",
];
export const MOVE_VERBS = {
  go: verb(
    "task",
    "go [-h] TASK --by PERSON --words WORDS",
    "relay a person's go",
    [positional("id", "TASK"), ...said],
    lines,
  ),
  back: verb(
    "task",
    "back [-h] TASK [STEP] --reason REASON --by PERSON --words WORDS",
    "relay a person's send-back or reopen",
    [
      positional("id", "TASK"),
      positional("target", "STEP", false),
      option("reason", "REASON"),
      ...said,
    ],
    [
      ...lines,
      "STEP                  an earlier step; defaults to on_fail",
      "--reason REASON       why the task is sent back",
    ],
  ),
};
export function moveCommand(
  name: "go" | "back",
  a: Readonly<Record<string, unknown>>,
): MoveCommand | string {
  if (typeof a["by"] !== "string" || typeof a["words"] !== "string")
    return "a move needs --by PERSON and --words WORDS";
  if (name === "back" && typeof a["reason"] !== "string") return "send back needs --reason REASON";
  return {
    kind: "task",
    verb: name,
    id: a["id"] as string,
    by: a["by"],
    words: a["words"],
    target: (a["target"] ?? null) as string | null,
    reason: (a["reason"] ?? null) as string | null,
  };
}
export async function runMove(
  command: MoveCommand,
  call: Call,
  out: (text: string) => void,
): Promise<number> {
  let act = "go";
  if (command.verb === "back") {
    const shown = (await call("task-show", { id: command.id })) as { task: { state: string } };
    act = shown.task.state === "done" ? "reopen" : "send-back";
  }
  const payload =
    command.verb === "go"
      ? { task: command.id }
      : { task: command.id, target: command.target, reason: command.reason };
  const answer = (await call("relay", {
    act,
    person: command.by,
    task: command.id,
    words: command.words,
    where: "command",
    when: null,
    payload,
  })) as {
    seq: number | null;
    state: string | null;
    problems: readonly string[];
    settled?: string;
  };
  out(
    `${answer.problems.length ? answer.problems.map(oneLine).join("\n") : `act ${answer.seq}: ${answer.state}`}\n`,
  );
  if (answer.settled === "conflict" || answer.settled === "failed")
    out(`parent settle: ${answer.settled}\n`);
  return answer.problems.length ? 2 : 0;
}
