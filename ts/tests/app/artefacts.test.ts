import { expect, test } from "bun:test";
import {
  type Actor,
  agent,
  Conflict,
  Forbidden,
  LodgeError,
  MAX_ARTEFACT_BYTES,
  NotFound,
  ProjectArtefacts,
  ProjectTasks,
  person,
} from "#app";
import { MemoryArtefacts } from "./artefact-fakes.ts";
import { CountingIds } from "./fakes.ts";
import { MemoryTasks } from "./task-fakes.ts";

const BYTES = new Uint8Array([0, 255, 10, 13, 128]);
function session(task: string): Actor {
  return agent("builder", { id: "r-000001", task });
}
const PLACE = { step: "review", entry: 2, seq: 41 };
async function setup(actor: Actor = agent("builder")) {
  const port = new MemoryArtefacts(["work"], (_project, task) => ({ ...PLACE, task })),
    tasks = new MemoryTasks(),
    ids = new CountingIds();
  const made = new ProjectTasks(tasks, ids, "work", person("ada"));
  const task = await made.create({ title: "Draw the page" });
  const other = await made.create({ title: "Write the report" });
  const artefacts = (as: Actor = actor) => new ProjectArtefacts(port, tasks, ids, "work", as);
  return { port, tasks, ids, task, other, artefacts };
}
const upload = (task: string, extra: Record<string, unknown> = {}) => ({
  task,
  name: "page.html",
  kind: null,
  mediaType: null,
  bytes: BYTES,
  ...extra,
});

test("add_mints_an_a_id_and_answers_version_one", async () => {
  const { port, task, artefacts } = await setup();
  const added = await artefacts().add(upload(task.id, { kind: "mock", mediaType: "text/html" }));
  expect(added.artefact).toMatchObject({
    id: "a-333333",
    task: task.id,
    name: "page.html",
    kind: "mock",
  });
  expect(added.version).toMatchObject({ version: 1, size: 5, mediaType: "text/html" });
  expect(added.version.by).toBe("agent builder");
  expect(port.uploads.map((u) => u.upload.id)).toEqual(["a-333333"]);
});
test("kind_and_media_type_have_defaults", async () => {
  const { task, artefacts } = await setup();
  const added = await artefacts().add(upload(task.id));
  expect(added.artefact.kind).toBe("other");
  expect(added.version.mediaType).toBe("application/octet-stream");
});
test("the_same_name_on_the_same_task_is_a_new_version_and_nothing_is_overwritten", async () => {
  const { task, other, artefacts } = await setup();
  const first = await artefacts().add(upload(task.id, { kind: "mock" }));
  const second = await artefacts().add(upload(task.id, { bytes: new Uint8Array([7]) }));
  expect(second.artefact.id).toBe(first.artefact.id);
  expect(second.version.version).toBe(2);
  expect(second.artefact.kind).toBe("mock");
  expect([...(await artefacts().get(first.artefact.id, 1)).bytes]).toEqual([...BYTES]);
  expect([...(await artefacts().get(first.artefact.id, null)).bytes]).toEqual([7]);
  const elsewhere = await artefacts().add(upload(other.id));
  expect(elsewhere.artefact.id).not.toBe(first.artefact.id);
  expect(elsewhere.version.version).toBe(1);
});
test("a_new_version_keeps_its_kind", async () => {
  const { task, artefacts } = await setup();
  const first = await artefacts().add(upload(task.id, { kind: "mock" }));
  await expect(artefacts().add(upload(task.id, { kind: "report" }))).rejects.toThrow(
    new LodgeError(`${first.artefact.id} is a mock; a new version keeps its kind`),
  );
});
test("names_follow_the_attachment_name_rules", async () => {
  const { task, artefacts } = await setup();
  const held = "holds a control, format, separator, or variation character";
  for (const [name, message] of [
    ["", "'' is not a plain file name"],
    ["..", "'..' is not a plain file name"],
    [".git", "'.git' is not a plain file name"],
    ["a/b.html", "'a/b.html' is not a plain file name"],
    ["a\\b.html", "'a\\\\b.html' is not a plain file name"],
    ["page\n.html", `'page\\n.html' ${held}`],
    ["\u202elmth.exe", `'\\u202elmth.exe' ${held}`],
    ["a\u2066b\u2069.html", `'a\\u2066b\\u2069.html' ${held}`],
    ["page\u200b.html", `'page\\u200b.html' ${held}`],
    ["a\ud800.html", `'a\\ud800.html' ${held}`],
    ["page\ufe0f.html", `'page\ufe0f.html' ${held}`],
    ["a\u{e0100}.html", `'a\u{e0100}.html' ${held}`],
    ["x".repeat(256), "a file name is at most 255 bytes in UTF-8; this one has 256"],
    ["é".repeat(128), "a file name is at most 255 bytes in UTF-8; this one has 256"],
  ] as const)
    await expect(artefacts().add(upload(task.id, { name }))).rejects.toThrow(
      new LodgeError(message),
    );
});
test("a_media_type_is_one_line_of_printable_text", async () => {
  const { task, artefacts } = await setup();
  for (const mediaType of ["", " text/html", "text/html\n", "x".repeat(101)])
    await expect(artefacts().add(upload(task.id, { mediaType }))).rejects.toThrow(
      new LodgeError("a media type is up to 100 printable characters, such as text/html"),
    );
  const added = await artefacts().add(upload(task.id, { mediaType: "text/html; charset=utf-8" }));
  expect(added.version.mediaType).toBe("text/html; charset=utf-8");
});
test("more_bytes_than_the_limit_are_refused_with_the_limit_named", async () => {
  const { port, task, artefacts } = await setup();
  const bytes = new Uint8Array(MAX_ARTEFACT_BYTES + 1);
  await expect(artefacts().add(upload(task.id, { bytes }))).rejects.toThrow(
    new LodgeError(
      "an artefact version holds at most 6000000 bytes (about 5.7 MiB); this one has 6000001",
    ),
  );
  expect(port.uploads).toEqual([]);
  const full = await artefacts().add(upload(task.id, { bytes: bytes.subarray(1) }));
  expect(full.version.size).toBe(MAX_ARTEFACT_BYTES);
});
test("an_unknown_task_is_not_found", async () => {
  const { artefacts } = await setup();
  await expect(artefacts().add(upload("k-zzzzzz"))).rejects.toThrow(
    new NotFound("no task named k-zzzzzz"),
  );
  await expect(artefacts().list("k-zzzzzz")).rejects.toThrow(
    new NotFound("no task named k-zzzzzz"),
  );
});
test("a_session_uploads_to_its_own_task_only", async () => {
  const { port, task, other, artefacts } = await setup();
  await expect(artefacts(session(other.id)).add(upload(task.id))).rejects.toThrow(
    new Forbidden(
      `session r-000001 uploads only to its task ${other.id} and the tasks it created under it, not to ${task.id}`,
    ),
  );
  expect(port.uploads).toEqual([]);
  await artefacts(session(task.id)).add(upload(task.id));
  await artefacts(agent()).add(upload(other.id));
  await artefacts(person("ada")).add(upload(other.id, { name: "notes.md" }));
  expect(port.uploads.map((u) => u.actor)).toEqual(["agent builder", "agent", "ada"]);
});
test("list_answers_a_tasks_artefacts_or_all_of_the_project", async () => {
  const { task, other, artefacts } = await setup();
  const a = (await artefacts().add(upload(task.id))).artefact;
  const b = (await artefacts().add(upload(other.id))).artefact;
  expect((await artefacts().list(task.id)).items.map((x) => x.id)).toEqual([a.id]);
  expect((await artefacts().list(null)).items.map((x) => x.id)).toEqual([a.id, b.id]);
});
test("show_and_get_name_a_missing_artefact_or_version", async () => {
  const { task, artefacts } = await setup();
  const { artefact } = await artefacts().add(upload(task.id));
  expect(await artefacts().show(artefact.id)).toEqual(artefact);
  await expect(artefacts().show("a-zzzzzz")).rejects.toThrow(
    new NotFound("no artefact named a-zzzzzz"),
  );
  await expect(artefacts().get("a-zzzzzz", null)).rejects.toThrow(
    new NotFound("no artefact named a-zzzzzz"),
  );
  await expect(artefacts().get(artefact.id, 2)).rejects.toThrow(
    new NotFound(`${artefact.id} has no version 2; it has 1`),
  );
  const got = await artefacts().get(artefact.id, 1);
  expect(got.artefact).toEqual(artefact);
  expect(got.version).toEqual(artefact.versions[0] as never);
});
test("names_that_are_one_in_nfc_are_one_artefact", async () => {
  const { task, artefacts } = await setup();
  const first = await artefacts().add(upload(task.id, { name: "cafe\u0301.html" }));
  const second = await artefacts().add(upload(task.id, { name: "caf\u00e9.html" }));
  expect(first.artefact.name).toBe("caf\u00e9.html");
  expect([second.artefact.id, second.version.version]).toEqual([first.artefact.id, 2]);
  const longest = await artefacts().add(upload(task.id, { name: "x".repeat(255) }));
  expect(longest.artefact.name.length).toBe(255);
});

const REVIEW = new TextEncoder().encode("# Review\n\n## Important\n\n- The button has no label.\n");
const FORM =
  "the review was not stored, since its findings do not read; a review lists each finding as a line starting - or a ### heading under ## Blocking, ## Important, or ## Minor, or says No findings.";
test("a_review_upload_stores_its_findings_and_uploader", async () => {
  const { port, task, artefacts } = await setup();
  const added = await artefacts(session(task.id)).add(
    upload(task.id, { name: "review.md", kind: "review", bytes: REVIEW }),
  );
  const facts = {
    findings: [{ severity: "important", text: "The button has no label." }],
    uploader: { run: "r-000001" },
    step: "review",
    entry: 2,
    placeSeq: 41,
  };
  const stored = { artefact: added.artefact.id, version: 1, seq: added.version.seq, ...facts };
  expect(added.review).toEqual(stored as never);
  expect(added.reading).toEqual([
    "lodge read 1 finding: 0 blocking, 1 important, 0 minor",
    "important: The button has no label.",
  ]);
  expect(await port.reviews("work", task.id)).toEqual([stored as never]);
  const byHer = await artefacts(person("ada")).add(
    upload(task.id, { name: "review.md", kind: null, bytes: REVIEW }),
  );
  expect(byHer.review).toMatchObject({ uploader: { person: "ada" }, version: 2 });
});
test("a_review_with_no_findings_reads_so", async () => {
  const { task, artefacts } = await setup();
  const bytes = new TextEncoder().encode("Read it twice.\n\nNo findings.\n");
  const added = await artefacts().add(upload(task.id, { name: "r.md", kind: "review", bytes }));
  expect(added.reading).toEqual(["lodge read no findings: the review says No findings."]);
});
test("a_review_uploaded_with_a_project_token_has_no_uploader_run", async () => {
  const { port, task, artefacts } = await setup(agent("reviewer"));
  const added = await artefacts().add(
    upload(task.id, { name: "r.md", kind: "review", bytes: REVIEW }),
  );
  expect(added.review?.uploader).toBeNull();
  expect((await port.reviews("work", task.id)).map((r) => r.uploader)).toEqual([null]);
});
test("a_review_a_session_uploads_to_a_child_it_created_has_no_uploader_run", async () => {
  const { port, tasks, ids, artefacts } = await setup();
  const plan = await new ProjectTasks(tasks, ids, "work", person("ada")).create({
    title: "Plan the page",
    kind: "plan",
  });
  const asSession = new ProjectTasks(tasks, ids, "work", session(plan.id));
  const child = await asSession.create({ title: "Child", parent: plan.id });
  const added = await artefacts(session(plan.id)).add(
    upload(child.id, { name: "r.md", kind: "review", bytes: REVIEW }),
  );
  expect(added.review?.uploader).toBeNull();
  expect((await port.reviews("work", child.id)).map((r) => r.uploader)).toEqual([null]);
});
test("a_review_that_does_not_parse_is_refused_and_nothing_is_stored", async () => {
  const { port, task, artefacts } = await setup();
  const bytes = new TextEncoder().encode("## Important\nThe button has no label.\n");
  await expect(
    artefacts().add(upload(task.id, { name: "r.md", kind: "review", bytes })),
  ).rejects.toThrow(
    new LodgeError(
      `${FORM}\nline 2: text under ## Important that is not a finding; a finding is a line starting - or a ### heading\nline 1: ## Important holds no finding and does not say No findings.; list its findings or write No findings. under it`,
    ),
  );
  expect(port.uploads).toEqual([]);
});
test("a_new_version_of_a_review_is_read_as_a_review_and_other_kinds_are_not", async () => {
  const { port, task, artefacts } = await setup();
  await artefacts().add(upload(task.id, { name: "r.md", kind: "review", bytes: REVIEW }));
  await expect(
    artefacts().add(upload(task.id, { name: "r.md", kind: null, bytes: BYTES })),
  ).rejects.toThrow(
    new LodgeError(
      `${FORM}\nline 1: a character a page does not show, U+0000\nline 3: bytes that are not UTF-8`,
    ),
  );
  const mock = await artefacts().add(
    upload(task.id, { name: "m.html", kind: "mock", bytes: BYTES }),
  );
  expect(mock.review).toBeNull();
  expect(mock.reading).toEqual([]);
  expect((await port.reviews("work", task.id)).map((r) => r.version)).toEqual([1]);
});
test("a_review_kind_the_store_finds_without_facts_is_a_conflict", async () => {
  const { port, task, artefacts } = await setup();
  await artefacts().add(upload(task.id, { name: "r.md", kind: "review", bytes: REVIEW }));
  const raced = {
    id: "a-zzzzzz",
    task: task.id,
    name: "r.md",
    kind: null,
    mediaType: "text/markdown",
    bytes: REVIEW,
    review: null,
  };
  await expect(port.upload("work", agent(), raced)).rejects.toThrow(
    new Conflict("r.md became a review while this upload was read; upload it again"),
  );
});
test("a_new_review_upload_without_what_lodge_read_is_a_programming_error", async () => {
  const { port, task } = await setup();
  const bare = {
    id: "a-zzzzzz",
    task: task.id,
    name: "r.md",
    kind: "review" as const,
    mediaType: "text/markdown",
    bytes: REVIEW,
    review: null,
  };
  const refused = port.upload("work", agent(), bare);
  await expect(refused).rejects.toThrow(
    "a review upload carries what lodge read from it; the caller passed none",
  );
  await expect(refused).rejects.not.toBeInstanceOf(Conflict);
});
