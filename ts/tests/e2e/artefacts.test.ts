import { afterAll, expect, test } from "bun:test";
import { readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_ARTEFACT_BYTES } from "#app";
import { cleanupProjects, type Project, project } from "./project.ts";
import { seed } from "./support.ts";

afterAll(cleanupProjects);

const EVERY_BYTE = Uint8Array.from({ length: 1024 }, (_, i) => (i * 31 + 7) % 256);
const ID = "a-[0-9a-z]{6}";
async function ready(): Promise<{ p: Project; task: string }> {
  const p = await project();
  await seed(p);
  const r = await p.run("task", "new", "Draw the page");
  expect([r.code, r.err]).toEqual([0, ""]);
  return { p, task: r.out.split(" ")[1] ?? "" };
}
function file(p: Project, name: string, bytes: Uint8Array): string {
  const path = p.draft(name, "");
  writeFileSync(path, bytes);
  return path;
}
async function added(p: Project, ...argv: string[]): Promise<string> {
  const r = await p.run("artefact", "add", ...argv);
  expect([r.code, r.err]).toEqual([0, ""]);
  return r.out.match(new RegExp(ID, "u"))?.[0] ?? "";
}

test("add_then_get_gives_the_bytes_back_byte_for_byte", async () => {
  const { p, task } = await ready();
  const r = await p.run("artefact", "add", task, file(p, "page.bin", EVERY_BYTE), "--kind", "mock");
  expect([r.code, r.err]).toEqual([0, ""]);
  expect(r.out).toMatch(
    new RegExp(
      `^added ${ID} · mock · page\\.bin · on ${task} · 1 version\\n  version 1 · 1024 bytes · application/octet-stream · by agent at \\S+ · sha256 [0-9a-f]{64}\\n$`,
      "u",
    ),
  );
  const id = r.out.split(" ")[1] ?? "";
  const out = join(p.root, "..", "copy.bin");
  const got = await p.run("artefact", "get", id, "--out", out);
  expect([got.code, got.err, got.out]).toEqual([
    0,
    "",
    `wrote version 1 of ${id}, 1024 bytes, to ${out}\n`,
  ]);
  expect(new Uint8Array(readFileSync(out))).toEqual(EVERY_BYTE);
  const piped = await p.runBytes("artefact", "get", id);
  expect([piped.code, piped.err]).toEqual([0, ""]);
  expect(piped.bytes).toEqual(EVERY_BYTE);
});
test("a_second_add_of_the_name_is_version_two_and_show_lists_both", async () => {
  const { p, task } = await ready();
  const id = await added(p, task, file(p, "page.html", new Uint8Array([1])), "--type", "text/html");
  const again = await p.run("artefact", "add", task, file(p, "page.html", new Uint8Array([2, 3])));
  expect(again.out).toMatch(
    new RegExp(
      `^added ${id} · other · page\\.html · on ${task} · 2 versions\\n  version 2 · 2 bytes · `,
      "u",
    ),
  );
  const shown = await p.run("artefact", "show", id);
  expect(shown.out).toMatch(
    new RegExp(
      `^${id} · other · page\\.html · on ${task} · 2 versions\\n  version 1 · 1 bytes · text/html · by agent at \\S+ · sha256 [0-9a-f]{64}\\n  version 2 · 2 bytes · application/octet-stream · `,
      "u",
    ),
  );
  const first = await p.runBytes("artefact", "get", id, "--version", "1");
  expect(first.bytes).toEqual(new Uint8Array([1]));
  const missing = await p.run("artefact", "get", id, "--version", "3");
  expect([missing.code, missing.err]).toEqual([2, `lodge: ${id} has no version 3; it has 2\n`]);
});
test("list_answers_the_project_or_one_task", async () => {
  const { p, task } = await ready();
  expect((await p.run("artefact", "list")).out).toBe("no artefacts\n");
  const other = (await p.run("task", "new", "Write the report")).out.split(" ")[1] ?? "";
  const a = await added(p, task, file(p, "a.html", new Uint8Array([1])));
  const b = await added(p, other, file(p, "b.md", new Uint8Array([2])), "--name", "report.md");
  expect((await p.run("artefact", "list")).out).toBe(
    `${a} · other · a.html · on ${task} · 1 version\n${b} · other · report.md · on ${other} · 1 version\n`,
  );
  expect((await p.run("artefact", "list", other)).out).toBe(
    `${b} · other · report.md · on ${other} · 1 version\n`,
  );
});
test("a_file_over_the_limit_is_refused_before_sending", async () => {
  const { p, task } = await ready();
  const path = file(p, "big.bin", new Uint8Array(MAX_ARTEFACT_BYTES + 1));
  const r = await p.run("artefact", "add", task, path);
  expect([r.code, r.out, r.err]).toEqual([
    2,
    "",
    `lodge: ${path}: an artefact version holds at most 6000000 bytes (about 5.7 MiB); this one has 6000001\n`,
  ]);
  expect((await p.run("artefact", "list")).out).toBe("no artefacts\n");
  const unreadable = await p.run("artefact", "add", task, join(p.root, "nosuch.bin"));
  expect(unreadable.err).toBe(
    `lodge: ${join(p.root, "nosuch.bin")}: cannot be read: No such file or directory\n`,
  );
});
test("an_artefact_has_its_own_thread_and_a_task_is_built_from_it", async () => {
  const { p, task } = await ready();
  const id = await added(p, task, file(p, "page.html", new Uint8Array([1])), "--kind", "mock");
  const asked = await p.run(
    "ask",
    id,
    "--kind",
    "question",
    "--by",
    "coordinator",
    p.draft("q.md", "Too wide?"),
  );
  expect([asked.code, asked.err]).toEqual([0, ""]);
  expect((await p.run("threads")).out).toContain("page.html");
  expect((await p.run("task", "built-from", task, id)).code).toBe(0);
  expect((await p.run("task", "show", task)).out).toContain(`\nbuilt from ${id}\n`);
  const missing = await p.run("task", "built-from", task, "a-zzzzzz");
  expect([missing.code, missing.err]).toEqual([2, "lodge: no artefact named a-zzzzzz\n"]);
});
test("get_out_never_replaces_a_file_or_follows_a_link", async () => {
  const { p, task } = await ready();
  const id = await added(p, task, file(p, "page.html", new Uint8Array([1])));
  const kept = p.draft("kept.txt", "keep me");
  const link = join(p.root, "..", "link.txt");
  symlinkSync(kept, link);
  for (const out of [kept, link]) {
    const r = await p.run("artefact", "get", id, "--out", out);
    expect([r.code, r.out, r.err]).toEqual([
      2,
      "",
      `lodge: ${out} exists already; get writes only a new file, so name another\n`,
    ]);
  }
  expect(readFileSync(kept, "utf8")).toBe("keep me");
});
test("add_refuses_what_is_not_a_regular_file", async () => {
  const { p, task } = await ready();
  const fifo = join(p.root, "..", "pipe");
  Bun.spawnSync(["mkfifo", fifo]);
  for (const path of [join(p.root, ".git"), fifo, "/dev/zero"]) {
    const r = await p.run("artefact", "add", task, path);
    expect([r.code, r.out, r.err]).toEqual([2, "", `lodge: ${path}: not a regular file\n`]);
  }
  expect((await p.run("artefact", "list")).out).toBe("no artefacts\n");
});
test("adding_a_review_prints_the_findings_lodge_read_and_a_bad_one_is_refused", async () => {
  const { p, task } = await ready();
  const text = "## Blocking\n- The page is blank.\n## Minor\n- A nit.\n- Another.\n";
  const r = await p.run(
    "artefact",
    "add",
    task,
    file(p, "review.md", new TextEncoder().encode(text)),
    "--kind",
    "review",
  );
  expect([r.code, r.err]).toEqual([0, ""]);
  expect(r.out).toEndWith(
    [
      "",
      "  lodge read 3 findings: 1 blocking, 0 important, 2 minor",
      "    blocking: The page is blank.",
      "    minor: A nit.",
      "    minor: Another.",
      "",
    ].join("\n"),
  );
  const bad = await p.run(
    "artefact",
    "add",
    task,
    file(p, "review.md", new TextEncoder().encode("Fine.\n")),
  );
  expect([bad.code, bad.out]).toEqual([2, ""]);
  expect(bad.err).toContain("the review lists no findings and does not say No findings.");
});
