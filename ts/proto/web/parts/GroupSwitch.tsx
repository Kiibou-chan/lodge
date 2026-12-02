export type GroupBy = "part" | "area";

interface Props {
  readonly by: GroupBy;
  readonly onBy: (by: GroupBy) => void;
  readonly class?: string;
}
// Chooses what a list of a project's entries is grouped by: the roadmap's parts, or the areas of
// the specification.
export function GroupSwitch({ by, onBy, class: extra }: Props) {
  return (
    <fieldset class={`segments${extra ? ` ${extra}` : ""}`}>
      <legend class="label">Group by</legend>
      {(["part", "area"] as const).map((each) => (
        <button
          key={each}
          type="button"
          class={by === each ? "on" : undefined}
          aria-pressed={by === each}
          onClick={() => onBy(each)}
        >
          {each === "part" ? "Part" : "Area"}
        </button>
      ))}
    </fieldset>
  );
}
