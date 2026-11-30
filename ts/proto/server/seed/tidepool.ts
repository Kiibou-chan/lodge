import type { Seeder } from "./agent.ts";
import { area, decision, entry } from "./drafts.ts";

// A second project, so that lists show items across projects.
// Returns the task the sample waiting item is about; the project follows no workflow.
export async function seedTidepool(s: Seeder): Promise<string> {
  const depth = await s.mint();
  const units = await s.add(
    decision(
      { title: "Depths are stored in metres", changes: [{ entry: depth, action: "create" }] },
      "Depths are stored in metres.",
      "The survey sheets use metres throughout.",
    ),
    entry(
      depth,
      "sheets",
      "Depths are stored in metres",
      "A depth is stored in metres, to one decimal place.",
    ),
    area("sheets", "Survey sheets", "What a survey sheet records.", [depth]),
  );
  await s.ask(
    units,
    "builder",
    "Two imported sheets give depths in feet. Convert them on import, or refuse the sheets?",
    "doubt",
  );
  const exported = await s.agent("task-new", {
    title: "Export of survey sheets",
    text: "Write a season's sheets out as one spreadsheet.",
    assignee: s.w.person,
  });
  return exported["id"] as string;
}
