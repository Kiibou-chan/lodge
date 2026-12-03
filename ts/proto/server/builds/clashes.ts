// Where a judge asks for what a check without a model keeps as it is: a finding that names a test
// file of an earlier step, which the check of earlier tests forbids changing. lodge rules on
// neither; the two stand side by side for the author.
import type { Clash, JudgedCheck, Waiting } from "../../shared/build.ts";
import { JUDGED_CHECKS } from "../../shared/build.ts";

type Finding = Extract<Waiting, { kind: "finding" }>;

export function clashesIn(
  waiting: readonly Waiting[],
  earlierTests: readonly string[],
): readonly Clash[] {
  const judged = (item: Waiting): item is Finding =>
    item.kind === "finding" && JUDGED_CHECKS.includes(item.check as JudgedCheck);
  return waiting.filter(judged).flatMap((item) => {
    const named = earlierTests.filter((path) => item.text.includes(path));
    if (named.length === 0) return [];
    const files = named.map((path) => `“${path}”`).join(", ");
    return [
      {
        judged: item,
        plain: {
          check: "earlier-test-files",
          text: `${files} ${named.length === 1 ? "is a test file" : "are test files"} of an earlier step, which this step does not change.`,
        },
      },
    ];
  });
}
