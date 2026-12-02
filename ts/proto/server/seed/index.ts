import type { ChatLog } from "../chats/log.ts";
import { seedShelfChat } from "../chats/shelf.ts";
import type { World } from "../world.ts";
import { type Seeder, seedProject } from "./agent.ts";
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
  // The calls of each made-up project, for the desks that write to one later.
  readonly seeders: Map<string, Seeder>;
  // The chat of the project that is a day into its first talk.
  readonly shelf: ChatLog;
}
// A new project's default name with the local date of some days ago.
const dated = (daysAgo: number) =>
  `new-${new Date(Date.now() - daysAgo * 86_400_000).toLocaleDateString("sv")}`;
// The latest dated name from a day ago backwards that no kept chat has.
function freeDated(taken: ReadonlySet<string>): string {
  let daysAgo = 1;
  while (taken.has(dated(daysAgo))) daysAgo += 1;
  return dated(daysAgo);
}

// `taken` holds the names of the projects kept from earlier runs, which the made-up ones leave free.
export async function seed(w: World, taken: ReadonlySet<string>): Promise<Seeded> {
  const kiln = await seedProject(w, "kiln");
  const { closing } = await seedKilnRecords(kiln);
  const { form, price, remind, store, booking } = await seedKilnTasks(kiln);
  await seedKilnWaiting(kiln, closing, form);
  const writing = await seedKilnWriting(kiln, closing);
  const tidepool = await seedProject(w, "tidepool");
  const exported = await seedTidepool(tidepool);
  const fresh = await seedProject(w, freeDated(taken));
  const shelf = await seedShelfChat(fresh);
  console.log(await importLodge(w, "lodge"));
  return {
    tasks: { price, remind, exported },
    sessions: { form: { id: form.id, task: form.task }, store, booking, exported },
    writing,
    seeders: new Map([kiln, tidepool, fresh].map((each) => [each.project, each])),
    shelf,
  };
}
