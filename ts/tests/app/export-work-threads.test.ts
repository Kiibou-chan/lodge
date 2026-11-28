import { expect, test } from "bun:test";
import {
  agent,
  Exporters,
  type ExportOutcome,
  exportFiles,
  exportingProjects,
  Lodge,
  type Projects,
  PublishOutcome,
  person,
} from "#app";
import { coreSettings, Raises, tree } from "#core";
import { CountingIds, FixedClock, MemoryStore } from "./fakes.ts";
import { AREA, ENTRY, FIRST } from "./support.ts";

const WORK = "work/threads/q-111111.md";

test("export_files_leave_work_threads_out", () => {
  const files = new Map([
    ["lodge/threads/q-222222.md", "record thread"],
    [WORK, "work thread"],
  ]);
  expect([...exportFiles(tree({ rev: null, files }), new Map()).keys()]).toEqual([
    "lodge/threads/q-222222.md",
    "lodge/decisions/.gitkeep",
    "lodge/spec/.gitkeep",
  ]);
});

test("the_export_writes_record_threads_and_never_work_threads", async () => {
  const store = new MemoryStore([AREA, ENTRY, FIRST]);
  const lodge = new Lodge(store, new FixedClock(), new CountingIds(), coreSettings(), agent(), {
    exists: async (id) => id === "k-aaaaaa",
  });
  const work = (await lodge.ask("k-aaaaaa", Raises.QUESTION, "coordinator", "Which?")).ids[0];
  const record = (await lodge.ask("s-aaaaaa", Raises.DOUBT, "coordinator", "Why?")).ids[0];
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
  const paths = [...(written[0]?.keys() ?? [])];
  expect(paths).toContain(`lodge/threads/${record}.md`);
  expect([...store.files.keys()]).toContain(`work/threads/${work}.md`);
  expect(paths.filter((p) => !p.startsWith("lodge/"))).toEqual([]);
});

test("a_write_of_work_threads_alone_starts_no_export", async () => {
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
  const publish = async (path: string) =>
    store.publish((await store.trees())[0], new Map([[path, "x"]]), "write");
  expect(await publish(WORK)).toBe(PublishOutcome.PUBLISHED);
  expect(calls).toEqual([]);
  expect(await publish("lodge/threads/q-222222.md")).toBe(PublishOutcome.PUBLISHED);
  expect(calls).toEqual(["storage"]);
});
