const ALL = /^(both|either|all|any)( of (them|these|the above)| (two|three|four))?[.!]?$/i;

// The choice that stands for other choices taken together: "Both", "All of them", or one that
// names two of the others. A point that may take more than one choice says so instead.
export function combining(choices: readonly string[]): string | undefined {
  const lower = choices.map((choice) => choice.toLowerCase());
  return choices.find(
    (choice, at) =>
      ALL.test(choice) ||
      lower.filter((other, index) => index !== at && lower[at]?.includes(other)).length >= 2,
  );
}
