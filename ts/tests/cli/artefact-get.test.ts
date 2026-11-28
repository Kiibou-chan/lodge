import { afterAll, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { type Io, run } from "#cli";
import { cleanupProjects, project } from "../e2e/project.ts";

afterAll(cleanupProjects);

const BYTES = new Uint8Array([1, 2, 3]);
const hex = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
function answer(sha256: string): Response {
  const version = { version: 1, size: 3, sha256, mediaType: "x/y", by: "agent", at: "t", seq: 1 };
  const artefact = {
    id: "a-000001",
    task: "k-000001",
    name: "p",
    kind: "other",
    versions: [version],
  };
  return new Response(
    JSON.stringify({ result: { artefact, version, bytes: Buffer.from(BYTES).toString("base64") } }),
    { headers: { "Lodge-Version": "0.3.0" } },
  );
}
async function get(argv: string[], io: Partial<Io>, sha256: string) {
  const p = await project();
  let out = "",
    err = "",
    fetched = 0;
  const written: (string | null)[] = [];
  const code = await run(["artefact", "get", "a-000001", ...argv], {
    cwd: p.root,
    env: {},
    version: "0.3.0",
    out: (t) => {
      out += t;
    },
    err: (t) => {
      err += t;
    },
    fetch: async () => {
      fetched++;
      return answer(sha256);
    },
    writeBytes: (path) => {
      written.push(path);
    },
    ...io,
  });
  return { code, out, err, fetched, written, root: p.root };
}
test("get_refuses_bytes_that_do_not_match_the_recorded_hash", async () => {
  const wrong = "0".repeat(64);
  const r = await get(["--out", "copy.bin"], {}, wrong);
  expect([r.code, r.out, r.written]).toEqual([2, "", []]);
  expect(r.err).toBe(
    `lodge: a-000001 version 1 came back with sha256 ${hex(BYTES)}, not the recorded ${wrong}; nothing was written\n`,
  );
  expect(existsSync(join(r.root, "copy.bin"))).toBe(false);
  expect((await get(["--out", "copy.bin"], {}, hex(BYTES))).written).toHaveLength(1);
});
test("get_without_out_refuses_a_terminal_before_asking", async () => {
  const r = await get([], { terminal: true }, hex(BYTES));
  expect([r.code, r.out, r.fetched, r.written]).toEqual([2, "", 0, []]);
  expect(r.err).toBe(
    "lodge: standard output is a terminal; name a file with --out, or redirect standard output\n",
  );
  expect((await get([], { terminal: false }, hex(BYTES))).written).toEqual([null]);
  expect((await get(["--out", "c.bin"], { terminal: true }, hex(BYTES))).code).toBe(0);
});
