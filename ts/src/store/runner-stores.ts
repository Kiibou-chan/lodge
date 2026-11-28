import type { Clock } from "#app";
import { lastEventOf } from "./last-event.ts";
import { SqlitePlacements } from "./placements.ts";
import type { LodgeDatabase } from "./schema.ts";
import { SqliteStartsSettings } from "./starts-settings.ts";

// The stores the runners read and write, over one database.
export function runnerStores(database: LodgeDatabase, clock: Clock) {
  return {
    placements: new SqlitePlacements(database, clock),
    starts: new SqliteStartsSettings(database, clock),
    lastEvent: lastEventOf(database),
  };
}
