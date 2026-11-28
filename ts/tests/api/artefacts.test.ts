import { expect, test } from "bun:test";
import { issueToken } from "#api";
import { MAX_ARTEFACT_BYTES } from "#app";
import { world } from "./world.ts";

type World = Awaited<ReturnType<typeof world>>;
async function call(w: World, operation: string, body: Record<string, unknown>) {
  const response = await w.fetch(w.request(operation, { project: "work", ...body }));
  return { status: response.status, answer: (await response.json()) as Record<string, unknown> };
}
async function ok(w: World, operation: string, body: Record<string, unknown>) {
  const r = await call(w, operation, body);
  expect(r.status, JSON.stringify(r.answer)).toBe(200);
  return r.answer["result"] as Record<string, unknown> & { id: string; items?: unknown };
}
const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
const EVERY_BYTE = Uint8Array.from({ length: 512 }, (_, i) => (i * 7) % 256);

test("an_upload_comes_back_byte_for_byte_as_base64_in_the_answer", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const added = await ok(w, "artefact-add", {
    task: task.id,
    name: "page.html",
    kind: "mock",
    mediaType: "text/html",
    bytes: base64(EVERY_BYTE),
  });
  const artefact = added["artefact"] as { id: string; versions: unknown[] };
  expect(artefact).toMatchObject({ task: task.id, name: "page.html", kind: "mock" });
  expect(added["version"]).toMatchObject({
    version: 1,
    size: 512,
    sha256: new Bun.CryptoHasher("sha256").update(EVERY_BYTE).digest("hex"),
    mediaType: "text/html",
    by: "agent",
  });
  const got = await ok(w, "artefact-get", { id: artefact.id });
  expect(new Uint8Array(Buffer.from(got["bytes"] as string, "base64"))).toEqual(EVERY_BYTE);
  expect(got["artefact"]).toEqual(artefact);
  expect(await ok(w, "artefact-show", { id: artefact.id })).toEqual(artefact as never);
  expect((await ok(w, "artefact-list", { task: task.id })).items).toEqual([artefact]);
  expect((await ok(w, "artefact-list", {})).items).toEqual([artefact]);
  await w.database.close();
});
test("a_second_upload_is_version_two_and_get_takes_a_version", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const body = { task: task.id, name: "page.html", bytes: base64(new Uint8Array([1])) };
  const first = (await ok(w, "artefact-add", body))["artefact"] as { id: string };
  await ok(w, "artefact-add", { ...body, bytes: base64(new Uint8Array([2, 2])) });
  const one = await ok(w, "artefact-get", { id: first.id, version: 1 });
  expect(one["bytes"]).toBe(base64(new Uint8Array([1])));
  const latest = await ok(w, "artefact-get", { id: first.id, version: null });
  expect([latest["bytes"], (latest["version"] as { version: number }).version]).toEqual([
    base64(new Uint8Array([2, 2])),
    2,
  ]);
  for (const version of [0, 1.5, "1"]) {
    const r = await call(w, "artefact-get", { id: first.id, version });
    expect([r.status, r.answer]).toEqual([
      400,
      {
        error: {
          kind: "usage",
          message: "artefact-get: version must be a whole number from 1 or null",
        },
      },
    ]);
  }
  await w.database.close();
});
test("bytes_must_be_base64", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  for (const bytes of ["abc", "ab=c", "####", "YQ", 12, null]) {
    const r = await call(w, "artefact-add", { task: task.id, name: "a.bin", bytes });
    expect([r.status, r.answer]).toEqual([
      400,
      { error: { kind: "usage", message: "artefact-add: bytes must be base64 text" } },
    ]);
  }
  await w.database.close();
});
test("bytes_over_the_limit_are_refused_inside_the_body_limit", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const r = await call(w, "artefact-add", {
    task: task.id,
    name: "big.bin",
    bytes: base64(new Uint8Array(MAX_ARTEFACT_BYTES + 1)),
  });
  expect([r.status, r.answer]).toEqual([
    400,
    {
      error: {
        kind: "usage",
        message:
          "an artefact version holds at most 6000000 bytes (about 5.7 MiB); this one has 6000001",
      },
    },
  ]);
  expect((await ok(w, "artefact-list", {})).items).toEqual([]);
  await w.database.close();
});
test("a_task_is_built_from_a_real_artefact", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const added = await ok(w, "artefact-add", { task: task.id, name: "m.html", bytes: "" });
  const id = (added["artefact"] as { id: string }).id;
  const built = await ok(w, "task-new", { title: "Build the page", builtFrom: id });
  expect(built["builtFrom"]).toBe(id);
  const missing = await call(w, "task-new", { title: "Build", builtFrom: "a-zzzzzz" });
  expect([missing.status, missing.answer]).toEqual([
    404,
    { error: { kind: "not-found", message: "no artefact named a-zzzzzz" } },
  ]);
  await w.database.close();
});
test("an_artefact_has_its_own_thread", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const added = await ok(w, "artefact-add", { task: task.id, name: "m.html", bytes: "" });
  const id = (added["artefact"] as { id: string }).id;
  const asked = await call(w, "ask", {
    ref: id,
    raises: "question",
    by: "agent",
    text: "Is the form too wide?",
  });
  expect(asked.status, JSON.stringify(asked.answer)).toBe(200);
  const threads = await ok(w, "threads", {});
  expect(JSON.stringify(threads)).toContain(id);
  const missing = await call(w, "ask", {
    ref: "a-zzzzzz",
    raises: "question",
    by: "agent",
    text: "Where?",
  });
  expect([missing.status, missing.answer]).toEqual([
    404,
    { error: { kind: "not-found", message: "no artefact named a-zzzzzz" } },
  ]);
  await w.database.close();
});
test("the_signed_in_person_uploads_and_reads_too", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const r = await w.asPerson("artefact-add", {
    project: "work",
    task: task.id,
    name: "notes.md",
    kind: "review",
    bytes: base64(new TextEncoder().encode("Fine.\n\nNo findings.\n")),
  });
  expect(r.status).toBe(200);
  const answer = (await r.json()) as {
    result: { version: { by: string }; review: { uploader: unknown; findings: unknown } };
  };
  expect(answer.result.version.by).toBe("ada");
  expect(answer.result.review).toMatchObject({ uploader: { person: "ada" }, findings: [] });
  await w.database.close();
});
test("no_get_route_serves_an_artefact", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const added = await ok(w, "artefact-add", {
    task: task.id,
    name: "page.html",
    mediaType: "text/html",
    bytes: base64(new TextEncoder().encode("<script>alert(1)</script>")),
  });
  const id = (added["artefact"] as { id: string }).id;
  for (const path of [`/api/v1/artefact-get`, `/artefacts/${id}`, `/api/v1/artefact-get/${id}`]) {
    const response = await w.fetch(
      new Request(`https://lodge.test${path}`, {
        headers: { Authorization: `Bearer ${w.issued.secret}` },
      }),
    );
    expect(response.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(await response.text()).not.toContain("<script>");
  }
  await w.database.close();
});
test("an_artefact_outlives_its_task's_end", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const body = { task: task.id, name: "page.html", bytes: base64(EVERY_BYTE) };
  const artefact = (await ok(w, "artefact-add", body))["artefact"] as { id: string };
  await ok(w, "task-done", { id: task.id });
  expect((await ok(w, "artefact-get", { id: artefact.id }))["bytes"]).toBe(base64(EVERY_BYTE));
  expect((await ok(w, "artefact-list", { task: task.id })).items).toEqual([
    expect.objectContaining({ id: artefact.id }),
  ]);
  await w.database.close();
});
test("another_project's_artefact_is_unreachable_by_id", async () => {
  const w = await world();
  await w.createProject("elsewhere", {});
  const there = await issueToken(w.options, "elsewhere", "test", null);
  const send = async (operation: string, body: Record<string, unknown>) =>
    (await w.fetch(w.request(operation, { project: "elsewhere", ...body }, there.secret))).json();
  const task = ((await send("task-new", { title: "Draw there" })) as { result: { id: string } })
    .result;
  const added = (await send("artefact-add", {
    task: task.id,
    name: "page.html",
    bytes: base64(EVERY_BYTE),
  })) as { result: { artefact: { id: string } } };
  const id = added.result.artefact.id;
  for (const operation of ["artefact-get", "artefact-show"])
    expect(await call(w, operation, { id })).toEqual({
      status: 404,
      answer: { error: { kind: "not-found", message: `no artefact named ${id}` } },
    });
  const asPerson = await w.asPerson("artefact-get", { project: "work", id });
  expect(asPerson.status).toBe(404);
  expect((await ok(w, "artefact-list", {})).items).toEqual([]);
  await w.database.close();
});
test("a_review_upload_answers_the_findings_lodge_read", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const review = "## Blocking\n- The page is blank.\n## Minor\n- A nit.\n";
  const added = await ok(w, "artefact-add", {
    task: task.id,
    name: "review.md",
    kind: "review",
    bytes: base64(new TextEncoder().encode(review)),
  });
  const { artefact, version } = added as unknown as {
    artefact: { id: string };
    version: { seq: number };
  };
  expect(added["review"]).toEqual({
    artefact: artefact.id,
    version: 1,
    seq: version.seq,
    findings: [
      { severity: "blocking", text: "The page is blank." },
      { severity: "minor", text: "A nit." },
    ],
    uploader: null,
    step: null,
    entry: null,
    placeSeq: null,
  });
  expect(added["reading"]).toEqual([
    "lodge read 2 findings: 1 blocking, 0 important, 1 minor",
    "blocking: The page is blank.",
    "minor: A nit.",
  ]);
  const mock = await ok(w, "artefact-add", { task: task.id, name: "m.html", bytes: "" });
  expect(mock["review"]).toBeNull();
  await w.database.close();
});
test("a_review_whose_findings_do_not_read_is_refused", async () => {
  const w = await world();
  const task = await ok(w, "task-new", { title: "Draw the page" });
  const r = await call(w, "artefact-add", {
    task: task.id,
    name: "review.md",
    kind: "review",
    bytes: base64(new TextEncoder().encode("Looks fine.\n")),
  });
  expect([r.status, r.answer]).toEqual([
    400,
    {
      error: {
        kind: "usage",
        message:
          "the review was not stored, since its findings do not read; a review lists each finding as a line starting - or a ### heading under ## Blocking, ## Important, or ## Minor, or says No findings.\nthe review lists no findings and does not say No findings.",
      },
    },
  ]);
  expect((await ok(w, "artefact-list", { task: task.id })).items).toEqual([]);
  await w.database.close();
});
