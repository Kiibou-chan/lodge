import type { Carried } from "../../../shared/subparts.ts";

interface Props {
  readonly carried: readonly Carried[];
  readonly picked: number | null;
  readonly onPick: (line: number | null) => void;
  // The row the pointer is on in the map, whose lines stand out.
  readonly hover: string | null;
}
// The plan's contract line by line, with the subparts that carry each and the lines nobody
// carries. Picking a line lights the subparts that carry it.
export function ContractCarry({ carried, picked, onPick, hover }: Props) {
  if (carried.length === 0)
    return <p class="meta">The contract has no lines yet, so no subpart carries one.</p>;
  return (
    <ol class="carry-list" aria-label="Who carries each line of the contract">
      {carried.map((each) => (
        <li
          key={each.line}
          data-lit={each.by.some((by) => by.row.id === hover) || undefined}
          data-none={each.by.length === 0 || undefined}
        >
          <button
            type="button"
            class="carry-line"
            aria-pressed={picked === each.line}
            onClick={() => onPick(picked === each.line ? null : each.line)}
          >
            <span class="carry-number">{each.line}</span>
            <span>{each.text}</span>
          </button>
          <span class="carry-by">
            {each.by.length === 0 ? (
              <span class="tag" data-tone="question">
                Nobody carries this line
              </span>
            ) : (
              each.by.map((by) => (
                <span key={by.row.id} class="tag" title={by.row.text}>
                  {by.row.name}
                  {by.part && <span class="meta">: {by.part}</span>}
                </span>
              ))
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}
