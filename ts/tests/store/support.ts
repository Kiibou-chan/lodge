import { afterEach } from "bun:test";
import type { Clock } from "#app";
import {
  type LodgeDatabase,
  openDatabase,
  SqliteArtefacts,
  SqliteProjects,
  SqliteStore,
  type SqliteTasks,
  tasksCheckingArtefacts,
} from "#store";
import { FixedClock } from "../app/fakes.ts";

const opened: LodgeDatabase[] = [];
afterEach(async () => {
  for (const db of opened.splice(0)) await db.close();
});
export async function setup(name = "storage", owner = "author") {
  const database = await openDatabase(":memory:");
  opened.push(database);
  const clock = new FixedClock();
  const projects = new SqliteProjects(database, clock);
  await projects.create(name, owner);
  const store = new SqliteStore(database, name, owner, clock);
  return { database, projects, store, clock };
}
export async function events(database: LodgeDatabase) {
  return database.db.selectFrom("events").selectAll().orderBy("seq", "asc").execute();
}
// The tasks as the server wires them, checking built-from against this database's artefacts.
export function tasksOf(database: LodgeDatabase, clock: Clock): SqliteTasks {
  return tasksCheckingArtefacts(database, clock, new SqliteArtefacts(database, clock));
}
