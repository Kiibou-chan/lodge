import { expect, test } from "bun:test";
import { person, type Settings, type Workflows } from "#app";
import { DEFAULT_PLAN, DEFAULT_TASK, defaultWorkflow } from "#core";
import { SqliteSettings, SqliteWorkflows } from "#store";
import { world } from "../api/world.ts";
import { MemorySettings } from "./act-fakes.ts";
import { MemoryStore } from "./fakes.ts";
import { MemoryWorkflows } from "./workflow-fakes.ts";

const DOCS = [
  { text: DEFAULT_PLAN, workflow: defaultWorkflow("plan") },
  { text: DEFAULT_TASK, workflow: defaultWorkflow("task") },
] as const;
for (const kind of ["memory", "sqlite"] as const) {
  const ready = async (): Promise<{ workflows: Workflows; settings: Settings }> => {
    if (kind === "memory")
      return { workflows: new MemoryWorkflows(), settings: new MemorySettings(new MemoryStore()) };
    const w = await world(false, false);
    return {
      workflows: new SqliteWorkflows(w.database, w.clock),
      settings: new SqliteSettings(w.database, w.clock),
    };
  };
  test(`${kind}_adopts_both_documents_or_neither`, async () => {
    const { workflows } = await ready();
    await workflows.adoptMany("work", person("ada"), [DOCS[1]], {}, null);
    await expect(workflows.adoptMany("work", person("ada"), DOCS, {}, null)).rejects.toThrow(
      "already adopted",
    );
    expect(await workflows.current("work", "plan")).toBeNull();
    expect(await workflows.history("work", "task")).toHaveLength(1);
    const another = await ready();
    expect(await another.workflows.adoptMany("work", person("ada"), DOCS, {}, null)).toHaveLength(
      2,
    );
  });
  test(`${kind}_settings_compare_read_and_answer_the_written_version`, async () => {
    const { settings } = await ready(),
      read = await settings.of("work");
    const written = await settings.set(
      "work",
      person("ada"),
      { ...read, silentAfter: 40 },
      null,
      null,
      read,
    );
    expect((await settings.of("work")).seq).toBe(written === "already" ? -1 : written.seq);
    expect(written).toMatchObject({ silentAfter: 40, seq: expect.any(Number) });
    await expect(
      settings.set("work", person("ada"), { ...read, silentAfter: 50 }, null, null, read),
    ).rejects.toThrow("changed meanwhile");
    expect((await settings.of("work")).silentAfter).toBe(40);
  });
}
