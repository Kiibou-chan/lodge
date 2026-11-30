import type { World } from "../world.ts";
import { seedProject } from "./agent.ts";
import { seedKilnRecords } from "./kiln-records.ts";
import { seedKilnTasks } from "./kiln-tasks.ts";
import { seedKilnWaiting } from "./kiln-waiting.ts";
import { type SeededWriting, seedKilnWriting } from "./kiln-writing.ts";
import { importLodge } from "./lodge-own.ts";
import { seedTidepool } from "./tidepool.ts";

// The IDs of the seeded tasks that the sample waiting items are about.
export interface SampleTasks {
  readonly price: string;
  readonly remind: string;
  readonly exported: string;
}
// The seeded session and tasks that the sample sessions are about.
export interface SampleSessions {
  readonly form: { readonly id: string; readonly task: string };
  readonly store: string;
  readonly booking: string;
  readonly exported: string;
}
export interface Seeded {
  readonly tasks: SampleTasks;
  readonly sessions: SampleSessions;
  readonly writing: SeededWriting;
}
export async function seed(w: World): Promise<Seeded> {
  const kiln = await seedProject(w, "kiln");
  const { closing } = await seedKilnRecords(kiln);
  const { form, price, remind, store, booking } = await seedKilnTasks(kiln);
  await seedKilnWaiting(kiln, closing, form);
  const writing = await seedKilnWriting(kiln, closing);
  const exported = await seedTidepool(await seedProject(w, "tidepool"));
  console.log(await importLodge(w, "lodge"));
  return {
    tasks: { price, remind, exported },
    sessions: { form: { id: form.id, task: form.task }, store, booking, exported },
    writing,
  };
}
