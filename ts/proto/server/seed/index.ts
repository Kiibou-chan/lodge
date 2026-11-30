import type { World } from "../world.ts";
import { seedProject } from "./agent.ts";
import { seedKilnRecords } from "./kiln-records.ts";
import { seedKilnWaiting } from "./kiln-waiting.ts";
import { seedTidepool } from "./tidepool.ts";

export async function seed(w: World): Promise<void> {
  const kiln = await seedProject(w, "kiln");
  const { closing } = await seedKilnRecords(kiln);
  await seedKilnWaiting(kiln, closing);
  await seedTidepool(await seedProject(w, "tidepool"));
}
