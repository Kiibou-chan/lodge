import { expect, test } from "bun:test";
import {
  agent,
  LodgeError,
  MAX_ARTEFACT_BYTES,
  ProjectArtefacts,
  ProjectTasks,
  person,
} from "#app";
import { REVIEW_LIMITS } from "#core";
import { MemoryArtefacts } from "./artefact-fakes.ts";
import { CountingIds } from "./fakes.ts";
import { MemoryTasks } from "./task-fakes.ts";

const FORM =
  "the review was not stored, since its findings do not read; a review lists each finding as a line starting - or a ### heading under ## Blocking, ## Important, or ## Minor, or says No findings.";
const SPELLED =
  "a line that reads as Important, which only the heading ## Important at the start of a line gives";
async function uploadReview(bytes: Uint8Array) {
  const port = new MemoryArtefacts(["work"]),
    tasks = new MemoryTasks(),
    ids = new CountingIds();
  const task = await new ProjectTasks(tasks, ids, "work", person("ada")).create({ title: "Page" });
  const artefacts = new ProjectArtefacts(port, tasks, ids, "work", agent("reviewer"));
  return {
    port,
    added: artefacts.add({ task: task.id, name: "r.md", kind: "review", mediaType: null, bytes }),
  };
}
const encoded = (text: string) => new TextEncoder().encode(text);
const padded = (size: number) => {
  const head = "## Minor\n- A nit.\n";
  return encoded(head + "\n".repeat(size - head.length));
};

test("a_review_of_256_kib_is_read_and_one_byte_more_is_refused_before_reading", async () => {
  expect(REVIEW_LIMITS.bytes).toBe(256 * 1024);
  expect((await (await uploadReview(padded(REVIEW_LIMITS.bytes))).added).reading).toEqual([
    "lodge read 1 finding: 0 blocking, 0 important, 1 minor",
    "minor: A nit.",
  ]);
  const over = await uploadReview(padded(REVIEW_LIMITS.bytes + 1));
  await expect(over.added).rejects.toThrow(
    new LodgeError(
      "the review was not stored, since it is 262145 bytes; a review is at most 262144 bytes",
    ),
  );
  expect(over.port.uploads).toEqual([]);
});
test("a_review_at_the_artefact_limit_is_refused_by_its_size_alone", async () => {
  const bytes = encoded(
    `No findings.\n${"**Important**\n".repeat(MAX_ARTEFACT_BYTES / 14 + 1)}`,
  ).slice(0, MAX_ARTEFACT_BYTES);
  const start = performance.now();
  const refusal = await (await uploadReview(bytes)).added.catch((e: Error) => e.message);
  const ms = performance.now() - start;
  console.log(`a review upload of ${MAX_ARTEFACT_BYTES} bytes refused in ${ms} ms`);
  expect(refusal).toBe(
    `the review was not stored, since it is ${MAX_ARTEFACT_BYTES} bytes; a review is at most 262144 bytes`,
  );
  expect(ms).toBeLessThan(3 * 50);
});
test("a_refusal_names_twenty_problems_and_counts_the_rest", async () => {
  expect(REVIEW_LIMITS.problems).toBe(20);
  const refusal = async (count: number) =>
    (await uploadReview(encoded(`No findings.\n${"**Important**\n".repeat(count)}`))).added.catch(
      (e: Error) => e.message,
    );
  const lines = (count: number) =>
    Array.from({ length: count }, (_, i) => `line ${i + 2}: ${SPELLED}`);
  expect(await refusal(20)).toBe([FORM, ...lines(20)].join("\n"));
  expect(await refusal(21)).toBe([FORM, ...lines(20), "and 1 more"].join("\n"));
});
