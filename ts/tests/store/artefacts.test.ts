import { expect, test } from "bun:test";
import { type Actor, type ArtefactUpload, agent, Conflict, LodgeError, NotFound } from "#app";
import { rebuild, SqliteArtefacts, SqliteStore, tasksCheckingArtefacts } from "#store";
import { events, setup } from "./support.ts";

const STAMP = "2026-10-29T09:30:00+01:00";
const EVERY_BYTE = Uint8Array.from({ length: 256 }, (_, i) => i);
function upload(extra: Partial<ArtefactUpload> = {}): ArtefactUpload {
  return {
    id: "a-000001",
    task: "k-000001",
    name: "page.html",
    kind: "mock",
    mediaType: "text/html",
    bytes: EVERY_BYTE,
    review: null,
    ...extra,
  };
}
const hex = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
function occurrences(haystack: Uint8Array, needle: Uint8Array): number {
  let found = 0;
  for (let i = 0; i + needle.length <= haystack.length; i++)
    if (needle.every((b, j) => haystack[i + j] === b)) found++;
  return found;
}
async function seeded() {
  const context = await setup();
  return { ...context, artefacts: new SqliteArtefacts(context.database, context.clock) };
}
const builder: Actor = agent("builder");

test("an_upload_is_one_event_holding_the_bytes_once_and_a_projection_row", async () => {
  const { database, artefacts } = await seeded();
  const artefact = await artefacts.upload("storage", builder, upload());
  expect(artefact).toEqual({
    id: "a-000001",
    task: "k-000001",
    name: "page.html",
    kind: "mock",
    versions: [
      {
        version: 1,
        size: 256,
        sha256: hex(EVERY_BYTE),
        mediaType: "text/html",
        by: "agent builder",
        at: STAMP,
        seq: artefact.versions[0]?.seq ?? -1,
      },
    ],
  });
  const last = (await events(database)).at(-1);
  expect([last?.kind, last?.actor, last?.path, last?.seq]).toEqual([
    "artefact-uploaded",
    "agent builder",
    null,
    artefact.versions[0]?.seq,
  ]);
  expect(occurrences(new Uint8Array(last?.body ?? []), EVERY_BYTE)).toBe(1);
  expect(await artefacts.artefacts("storage")).toEqual([artefact]);
});
test("each_upload_of_a_name_on_a_task_is_the_next_version_and_keeps_the_earlier_bytes", async () => {
  const { artefacts } = await seeded();
  await artefacts.upload("storage", builder, upload());
  const after = await artefacts.upload(
    "storage",
    agent(),
    upload({ id: "a-000002", kind: null, bytes: new Uint8Array([1, 2]) }),
  );
  expect(after.id).toBe("a-000001");
  expect(after.versions.map((v) => [v.version, v.size, v.by])).toEqual([
    [1, 256, "agent builder"],
    [2, 2, "agent"],
  ]);
  expect(await artefacts.bytes("storage", "a-000001", 1)).toEqual(EVERY_BYTE);
  expect(await artefacts.bytes("storage", "a-000001", 2)).toEqual(new Uint8Array([1, 2]));
  expect(await artefacts.bytes("storage", "a-000001", 3)).toBeNull();
});
test("a_new_version_keeps_its_kind_and_a_taken_id_is_a_conflict", async () => {
  const { artefacts } = await seeded();
  await artefacts.upload("storage", builder, upload());
  await expect(
    artefacts.upload("storage", builder, upload({ id: "a-000002", kind: "report" })),
  ).rejects.toThrow(new LodgeError("a-000001 is a mock; a new version keeps its kind"));
  await expect(
    artefacts.upload("storage", builder, upload({ name: "other.html" })),
  ).rejects.toThrow(new Conflict("an artefact already exists under ID a-000001"));
  expect((await artefacts.artefacts("storage")).map((a) => a.versions.length)).toEqual([1]);
});
test("artefacts_list_by_task_and_stay_in_their_project", async () => {
  const { database, projects, artefacts } = await seeded();
  await projects.create("elsewhere", "author");
  await artefacts.upload("storage", builder, upload());
  await artefacts.upload("storage", builder, upload({ id: "a-000002", task: "k-000002" }));
  await artefacts.upload("elsewhere", builder, upload({ id: "a-000003" }));
  expect((await artefacts.artefacts("storage")).map((a) => a.id)).toEqual(["a-000001", "a-000002"]);
  expect((await artefacts.artefacts("storage", "k-000002")).map((a) => a.id)).toEqual(["a-000002"]);
  expect(await artefacts.bytes("storage", "a-000003", 1)).toBeNull();
  expect(await artefacts.exists("storage", "a-000003")).toBe(false);
  expect(await artefacts.exists("elsewhere", "a-000003")).toBe(true);
  await expect(artefacts.artefacts("nowhere")).rejects.toThrow(
    new NotFound("no project named nowhere"),
  );
  await expect(artefacts.upload("nowhere", builder, upload())).rejects.toThrow(
    new NotFound("no project named nowhere"),
  );
  expect((await events(database)).filter((e) => e.project === "nowhere")).toEqual([]);
});
test("an_upload_leaves_the_tree_revision_alone", async () => {
  const { database, artefacts } = await seeded();
  const rev = async () =>
    (
      await database.db
        .selectFrom("heads")
        .select("rev")
        .where("project", "=", "storage")
        .executeTakeFirstOrThrow()
    ).rev;
  const before = await rev();
  await artefacts.upload("storage", builder, upload());
  expect(await rev()).toBe(before);
  await rebuild(database);
  expect(await rev()).toBe(before);
});
test("rebuild_restores_the_artefacts_and_their_bytes", async () => {
  const { database, artefacts } = await seeded();
  await artefacts.upload("storage", builder, upload());
  await artefacts.upload("storage", builder, upload({ bytes: new Uint8Array([9]) }));
  const before = await artefacts.artefacts("storage");
  expect(before.map((a) => a.versions.length)).toEqual([2]);
  await rebuild(database);
  expect(await artefacts.artefacts("storage")).toEqual(before);
  expect(await artefacts.bytes("storage", "a-000001", 1)).toEqual(EVERY_BYTE);
  expect(await artefacts.bytes("storage", "a-000001", 2)).toEqual(new Uint8Array([9]));
});
test("a_task_is_built_from_a_real_artefact_of_its_project", async () => {
  const { database, clock, projects, artefacts } = await seeded();
  await projects.create("elsewhere", "author");
  await artefacts.upload("elsewhere", builder, upload({ id: "a-000009" }));
  await artefacts.upload("storage", builder, upload());
  const tasks = tasksCheckingArtefacts(database, clock, artefacts);
  const fields = {
    title: "Build the page",
    text: "",
    kind: "task",
    parent: null,
    assignee: null,
    step: "",
  } as const;
  const task = await tasks.change("storage", builder, {
    change: "created",
    id: "k-000001",
    builtFrom: "a-000001",
    ...fields,
  });
  expect(task.builtFrom).toBe("a-000001");
  await expect(
    tasks.change("storage", builder, {
      change: "built-from",
      id: "k-000001",
      builtFrom: "a-000009",
    }),
  ).rejects.toThrow(new NotFound("no artefact named a-000009"));
});
test("the_store_names_an_artefact_as_a_work_item", async () => {
  const { database, clock, artefacts } = await seeded();
  await artefacts.upload("storage", builder, upload());
  const store = new SqliteStore(database, "storage", "author", clock);
  expect(await store.workItem("a-000001")).toEqual({
    id: "a-000001",
    title: "page.html",
    parent: "k-000001",
    creator: null,
    step: null,
  });
  expect(await store.workItem("a-000002")).toBeNull();
  const elsewhere = new SqliteStore(database, "other", "author", clock);
  expect(await elsewhere.workItem("a-000001")).toBeNull();
});

const FACTS = {
  findings: [{ severity: "minor", text: "A nit." }],
  uploader: { run: "r-000001" },
  step: "review",
  entry: 1,
} as const;
const REVIEW = new TextEncoder().encode("## Minor\n- A nit.\n");
const reviewUpload = (extra: Partial<ArtefactUpload> = {}) =>
  upload({
    name: "review.md",
    kind: "review",
    mediaType: "text/markdown",
    bytes: REVIEW,
    review: FACTS,
    ...extra,
  });
test("a_review_keeps_its_findings_uploader_and_position_through_rebuild", async () => {
  const { database, artefacts } = await seeded();
  const first = await artefacts.upload("storage", builder, reviewUpload());
  await artefacts.upload("storage", builder, upload({ id: "a-000002" }));
  const second = await artefacts.upload(
    "storage",
    builder,
    reviewUpload({ review: { ...FACTS, findings: [], uploader: null } }),
  );
  const expected = [
    { artefact: first.id, version: 1, seq: first.versions[0]?.seq, ...FACTS },
    {
      artefact: first.id,
      version: 2,
      seq: second.versions[1]?.seq,
      ...FACTS,
      findings: [],
      uploader: null,
    },
  ];
  expect(await artefacts.reviews("storage", "k-000001")).toEqual(expected as never);
  expect(await artefacts.reviews("storage", "k-000002")).toEqual([]);
  await rebuild(database);
  expect(await artefacts.reviews("storage", "k-000001")).toEqual(expected as never);
  expect(await artefacts.bytes("storage", first.id, 1)).toEqual(REVIEW);
});
test("a_review_upload_without_facts_is_a_conflict", async () => {
  const { artefacts } = await seeded();
  await expect(
    artefacts.upload("storage", builder, reviewUpload({ review: null })),
  ).rejects.toThrow(
    new Conflict("review.md became a review while this upload was read; upload it again"),
  );
  await artefacts.upload("storage", builder, reviewUpload());
  await expect(
    artefacts.upload("storage", builder, reviewUpload({ kind: null, review: null })),
  ).rejects.toThrow(Conflict);
  expect((await artefacts.reviews("storage", "k-000001")).length).toBe(1);
});
test("a_review_stored_before_findings_were_read_has_none", async () => {
  const { database, artefacts } = await seeded();
  const header = new TextEncoder().encode(
    JSON.stringify({
      id: "a-000009",
      task: "k-000001",
      name: "old.md",
      kind: "review",
      mediaType: "text/markdown",
      sha256: hex(REVIEW),
    }),
  );
  const body = new Uint8Array(4 + header.length + REVIEW.length);
  new DataView(body.buffer).setUint32(0, header.length);
  body.set(header, 4);
  body.set(REVIEW, 4 + header.length);
  await database.db
    .insertInto("events")
    .values({
      project: "storage",
      at: STAMP,
      actor: "agent",
      kind: "artefact-uploaded",
      path: null,
      body,
      message: null,
    })
    .execute();
  await rebuild(database);
  expect(await artefacts.reviews("storage", "k-000001")).toEqual([
    {
      artefact: "a-000009",
      version: 1,
      seq: expect.any(Number),
      findings: null,
      uploader: null,
      step: null,
      entry: null,
    },
  ] as never);
});
