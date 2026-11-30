import type { World } from "../world.ts";
import { seedProject } from "./agent.ts";
import { seedKilnRecords } from "./kiln-records.ts";
import { seedKilnTasks } from "./kiln-tasks.ts";
import { seedKilnWaiting } from "./kiln-waiting.ts";
import { importLodge } from "./lodge-own.ts";
import { seedTidepool } from "./tidepool.ts";

// The IDs of the seeded tasks that the sample waiting items are about.
export interface SampleTasks {
  readonly price: string;
  readonly remind: string;
  readonly exported: string;
}
export async function seed(w: World): Promise<SampleTasks> {
  const kiln = await seedProject(w, "kiln");
  const { closing } = await seedKilnRecords(kiln);
  const { form, price, remind } = await seedKilnTasks(kiln);
  await seedKilnWaiting(kiln, closing, form);
  const exported = await seedTidepool(await seedProject(w, "tidepool"));
  console.log(await importLodge(w, "lodge"));
  return { price, remind, exported };
}
