import { Check, PenLine, TriangleAlert } from "lucide-preact";
import { readCheck } from "../../api/writing.ts";
import { useLoad } from "../useLoad.ts";
import { CheckRun } from "./CheckRun.tsx";

const TIMES = ["", "once", "twice"];
const times = (n: number) => TIMES[n] ?? `${n} times`;

interface Props {
  readonly project: string;
  // What the check is filed under: a record's ID, or a thread's message.
  readonly target: string;
}
// Under a text an agent wrote: how its check against the writing rules went, one step from the
// drafts and findings. Nothing shows for a text that was never checked.
export function CheckLine({ project, target }: Props) {
  const check = useLoad(() => readCheck(project, target), [project, target]).data;
  if (!check) return null;
  if (check.state === "clean")
    return (
      <p class="check" data-state="clean">
        <Check size={14} aria-hidden="true" />
        Checked against {check.rules} writing rules, nothing found
      </p>
    );
  const left = check.left.length;
  return (
    <details class="check" data-state={check.state}>
      <summary>
        {left > 0 ? (
          <TriangleAlert size={14} aria-hidden="true" />
        ) : (
          <PenLine size={14} aria-hidden="true" />
        )}
        Redrafted {times(check.rounds.length)} against {check.rules} writing rules
        {left > 0 ? `, ${left} finding${left === 1 ? "" : "s"} left` : ", nothing left"}
      </summary>
      <CheckRun check={check} />
    </details>
  );
}
