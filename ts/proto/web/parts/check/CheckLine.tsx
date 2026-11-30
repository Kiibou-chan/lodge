import { PenLine, Check as Tick, TriangleAlert } from "lucide-preact";
import type { Check } from "../../api/writing.ts";
import { Fold } from "../Fold.tsx";
import { CheckRun } from "./CheckRun.tsx";

const TIMES = ["", "once", "twice"];
const times = (n: number) => TIMES[n] ?? `${n} times`;

interface Props {
  readonly check: Check;
  // The text as the agent published it.
  readonly text: string;
  readonly onRevise: (text: string) => Promise<unknown>;
}
// How a text's check against the writing rules went, one step from the drafts and findings. A text
// published with findings left is marked until the person revises it.
export function CheckLine({ check, text, onRevise }: Props) {
  if (check.state === "clean")
    return (
      <p class="check" data-state="clean">
        <Tick size={14} aria-hidden="true" />
        Checked against {check.rules} writing rules, nothing found
      </p>
    );
  const left = check.revision === null ? check.left.length : 0;
  const end = check.revision === null ? "nothing left" : "then revised by you";
  return (
    <Fold name="check" class="check" data-state={left > 0 ? "left" : "settled"}>
      <summary>
        {left > 0 ? (
          <TriangleAlert size={14} aria-hidden="true" />
        ) : (
          <PenLine size={14} aria-hidden="true" />
        )}
        Redrafted {times(check.rounds.length)} against {check.rules} writing rules,{" "}
        {left > 0 ? `${left} finding${left === 1 ? "" : "s"} left` : end}
      </summary>
      <CheckRun check={check} text={text} onRevise={onRevise} />
    </Fold>
  );
}
