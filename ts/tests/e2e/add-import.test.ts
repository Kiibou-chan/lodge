import { afterAll, expect, test } from "bun:test";
import { splitLines } from "#core";
import { cleanupProjects, project } from "./project.ts";
import { initialise } from "./support.ts";

afterAll(cleanupProjects);

const OLD = `---
kind: decision
title: "Keep old transcripts"
scope: product
decided_by: author
date: 2026-01-05
imported_from: {file: docs/choices.md, heading: "ITEM-9"}
---

Old transcripts are kept.
`;
test("import_needs_the_flag_and_a_listed_source", async () => {
  const p = await project();
  p.configure('[import]\nsources = ["docs/choices.md"]\n');
  await initialise(p);
  const path = p.draft("old.md", OLD);
  const refused = await p.run("add", path);
  expect(refused.code).toBe(2);
  expect(refused.err).toContain("imported_from");
  const added = await p.runAsPerson("add", "--import", path);
  expect([added.code, added.err]).toEqual([0, ""]);
  const published = added.out.match(/^published (d-[a-z0-9]{6})/mu);
  expect(published).toBeDefined();
  expect(published).not.toBeNull();
  const id = published?.[1];
  expect(id).toBeDefined();
  const shown = await p.run("show", id ?? "");
  expect(shown.out).toContain("imported");
  expect(shown.out).toContain("unquoted");
});
test("import_from_an_unlisted_source_fails_the_check", async () => {
  const p = await project();
  await initialise(p);
  const r = await p.run("add", "--import", p.draft("old.md", OLD));
  expect(r.code).toBe(1);
  expect(splitLines(r.out).at(-1)).toBe("not published: the check failed");
});
