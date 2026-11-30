import type { World } from "../world.ts";
import type { Run } from "../writing/types.ts";
import { seedProject } from "./agent.ts";
import { seedKilnRecords } from "./kiln-records.ts";
import { seedKilnTasks } from "./kiln-tasks.ts";
import { seedKilnWaiting } from "./kiln-waiting.ts";
import { seedKilnWriting } from "./kiln-writing.ts";
import { importLodge } from "./lodge-own.ts";
import { seedTidepool } from "./tidepool.ts";

// The IDs of the seeded tasks that the sample waiting items are about.
export interface SampleTasks {
  readonly price: string;
  readonly remind: string;
  readonly exported: string;
}
export interface Seeded {
  readonly tasks: SampleTasks;
  // The sample runs of the writing check, by the text each belongs to.
  readonly runs: ReadonlyMap<string, Run>;
}
export async function seed(w: World): Promise<Seeded> {
  const kiln = await seedProject(w, "kiln");
  const { closing } = await seedKilnRecords(kiln);
  const { form, price, remind } = await seedKilnTasks(kiln);
  await seedKilnWaiting(kiln, closing, form);
  const runs = await seedKilnWriting(kiln, closing);
  const exported = await seedTidepool(await seedProject(w, "tidepool"));
  console.log(await importLodge(w, "lodge"));
  return { tasks: { price, remind, exported }, runs };
}
