import { ArrowUpRight } from "lucide-preact";
import type { Need } from "../../../shared/planCalls.ts";
import type { Planning } from "../../../shared/plans.ts";
import { listed } from "../../parts/count.ts";
import { holdWords, needWords } from "./words.ts";

interface Props {
  readonly planning: Planning;
  // The needs of the part or row itself, without those of what it is in.
  readonly needs: readonly Need[];
}
// What a part or a row needs of others, as one line; nothing where it needs nothing.
export function NeedsLine({ planning, needs }: Props) {
  if (needs.length === 0) return null;
  // What is needed built comes first, so that "built" reads as its own.
  const named = needs
    .toSorted((a, b) => Number(b.of === "built") - Number(a.of === "built"))
    .map((need) => needWords(planning.names.get(need.on) ?? need.on, need.of));
  return (
    <p class="needs meta">
      <ArrowUpRight size={13} aria-hidden="true" /> Needs {listed(named)}
    </p>
  );
}

// What a part or a row still waits for, as one chip for each stage that something holds back.
export function HoldChips({ planning, of }: { readonly planning: Planning; readonly of: string }) {
  return (
    <>
      {holdWords(planning.holds(of)).map((text) => (
        <span key={text} class="step-chip" data-done="">
          {text}
        </span>
      ))}
    </>
  );
}
