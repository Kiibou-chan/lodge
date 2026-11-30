import { PenLine, Check as Tick, TriangleAlert } from "lucide-preact";
import type { Check } from "../../api/writing.ts";
import { count } from "../count.ts";
import { Fold } from "../Fold.tsx";
import { CheckRun } from "./CheckRun.tsx";

interface Props {
  readonly check: Check;
  // The text as the agent published it.
  readonly text: string;
  readonly onRevise: (text: string) => Promise<unknown>;
}
// How a text's check against the writing rules went, one step from the drafts and findings. A text
// published with findings left is marked until the person revises it.
export function CheckLine({ check, text, onRevise }: Props) {
  const against = `Checked against ${count(check.rules, "writing rule")}`;
  if (check.state === "clean")
    return (
      <p class="check" data-state="clean">
        <Tick size={14} aria-hidden="true" />
        {against}, nothing found
      </p>
    );
  const left = check.revision === null ? check.left.length : 0;
  const result = left > 0 ? `${count(left, "finding")} left` : "nothing left";
  const line =
    check.revision === null
      ? `${against}: ${result} after ${count(check.rounds.length, "redraft")}`
      : `${against}, then revised by you`;
  return (
    <Fold name="check" class="check" data-state={left > 0 ? "left" : "settled"}>
      <summary>
        {left > 0 ? (
          <TriangleAlert size={14} aria-hidden="true" />
        ) : (
          <PenLine size={14} aria-hidden="true" />
        )}
        {line}
      </summary>
      <CheckRun check={check} text={text} onRevise={onRevise} />
    </Fold>
  );
}
