import { MOVED, movedQuestion } from "../writing/samples.ts";
import type { Choice, Run } from "../writing/types.ts";
import type { Seeder } from "./agent.ts";
import { decision, entry } from "./drafts.ts";

export interface SeededWriting {
  // Each sample run of the writing check under the text it belongs to: a record's ID, or a
  // thread's ID and the message's place in it.
  readonly runs: ReadonlyMap<string, Run>;
  // The options of a question, by its thread.
  readonly choices: ReadonlyMap<string, Choice>;
}
// A decision and a question whose text went through the writing check, published as the check left
// them.
export async function seedKilnWriting(s: Seeder, closing: string): Promise<SeededWriting> {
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
  return {
    runs: new Map([
      [moved, MOVED.run],
      [`${thread}#0`, question.run],
    ]),
    choices: new Map([[thread, question.choice]]),
  };
}
