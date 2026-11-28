import { expect, test } from "bun:test";
import {
  agent,
  Exporters,
  type ExportOutcome,
  exportingProjects,
  Lodge,
  type Projects,
  PublishOutcome,
  person,
} from "#app";
import { coreSettings, Raises } from "#core";
import { CountingIds, FixedClock, MemoryStore } from "./fakes.ts";
import { AREA, ENTRY, FIRST, required } from "./support.ts";

test("the_export_writes_record_threads_and_never_work_threads", async () => {
  const store = new MemoryStore([AREA, ENTRY, FIRST]);
  store.workItems.set("k-aaaaaa", "Port the reader");
  const lodge = new Lodge(store, new FixedClock(), new CountingIds(), coreSettings(), agent());
  const work = required(
    (await lodge.ask("k-aaaaaa", Raises.QUESTION, "coordinator", "Which?")).ids[0],
  );
  const record = required(
    (await lodge.ask("s-aaaaaa", Raises.DOUBT, "coordinator", "Why?")).ids[0],
  );
  const written: ReadonlyMap<string, string>[] = [];
  const exporters = new Exporters({
    clock: new FixedClock(),
    targets: {
      target: async () => ({
        repository: "/synthetic/repository",
        branch: "records",
        remote: null,
      }),
      setTarget: async () => {},
    },
    storeFor: () => store,
    async write(_target, files): Promise<ExportOutcome> {
      written.push(files);
      return { kind: "committed", commit: "1" };
    },
    failed: (_project, error) => {
      throw error;
    },
  });
  await exporters.written("storage");
  const paths = [...required(written[0]).keys()];
  expect(paths).toContain(`lodge/threads/${record}.md`);
  expect(store.workThreadTexts.has(work)).toBe(true);
  expect(paths.filter((p) => p.includes(work))).toEqual([]);
  expect([...required(written[0]).values()].filter((text) => text.includes(work))).toEqual([]);
});

test("a_work_thread_write_starts_no_export", async () => {
  const inner = new MemoryStore();
  const calls: string[] = [];
  const projects = new Proxy({} as Projects, {
    get: (_, key) => {
      if (key === "storeFor") return () => inner;
      throw new Error(`unexpected method ${String(key)}`);
    },
  });
  const store = exportingProjects(projects, (project) => calls.push(project)).storeFor(
    "storage",
    person("ana"),
  );
  expect(
    await store.publishWorkThread(
      { id: "q-111111", about: "k-aaaaaa", base: null, text: "x", messages: 1 },
      "ask",
    ),
  ).toBe(PublishOutcome.PUBLISHED);
  expect(calls).toEqual([]);
  expect(
    await store.publish(
      (await store.trees())[0],
      new Map([["lodge/threads/q-222222.md", "x"]]),
      "",
    ),
  ).toBe(PublishOutcome.PUBLISHED);
  expect(calls).toEqual(["storage"]);
});
