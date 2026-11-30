import { MOVED, movedQuestion } from "../writing/samples.ts";
import type { Run } from "../writing/types.ts";
import type { Seeder } from "./agent.ts";
import { decision, entry } from "./drafts.ts";

// A decision and a question whose text went through the writing check, published as the check left
// them. Returns each run under the text it belongs to: a record's ID, or a thread's ID and the
// message's place in it.
export async function seedKilnWriting(
  s: Seeder,
  closing: string,
): Promise<ReadonlyMap<string, Run>> {
  const moving = await s.mint();
  const moved = await s.add(
    decision(
      { title: MOVED.title, by: "builder", changes: [{ entry: moving, action: "create" }] },
      MOVED.statement,
      MOVED.reasoning,
    ),
    entry(
      moving,
      "bookings",
      MOVED.title,
      "A member can move a booking to another firing.\nThe shelf space in the first firing is free again at once.",
    ),
  );
  const question = movedQuestion(closing);
  const thread = await s.ask(moved, "builder", question.text);
  return new Map([
    [moved, MOVED.run],
    [`${thread}#0`, question.run],
  ]);
}
