import { resolve } from "node:path";
import { coreSettings, importStore } from "#app";
import { zeroTwoCoreTable } from "#cli";
import { readStore } from "#git";
import type { World } from "../world.ts";

const CHECKOUT = resolve(import.meta.dir, "../../../..");

// lodge's own records, read from this checkout at HEAD and imported as the server's import does.
// The records of the author become the signed-in person's.
// Returns a line for the log: what was imported, or why nothing was.
export async function importLodge(w: World, project: string): Promise<string> {
  try {
    const copy = await readStore(CHECKOUT, "HEAD", "HEAD");
    const settings = copy.settings === null ? {} : zeroTwoCoreTable(copy.settings);
    await w.projects.create(project, w.person, settings);
    const result = await importStore(
      { ...copy, settings },
      project,
      w.person,
      w.projects,
      coreSettings(settings),
      w.options.clock,
    );
    if (result.kind === "check-failed")
      return `${project}: not imported, ${result.problems.length} problems at the ${result.stage} check`;
    return `${project}: imported ${result.decisions} decisions, ${result.entries} entries, ${result.areas} areas, and ${result.threads} threads`;
  } catch (error) {
    return `${project}: not imported, ${error instanceof Error ? error.message : String(error)}`;
  }
}
