import { expect, test } from "bun:test";
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cloudAgent } from "#runner";
import { agentWorld } from "./agent-world.ts";
import { memoryWorld as inWorld, PROMPT, settle, VIEW } from "./cloud-agent-world.ts";

const world = agentWorld();
const memoryWorld = (name?: string) => inWorld(world, name);

test("an_id_that_also_occurs_in_the_prompt_is_ignored", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.start(w.call, `${PROMPT} session_01Forged`);
  w.child.emit("View: https://claude.ai/code/session_01Forged");
  w.child.emit(VIEW.trimEnd());
  w.child.exit(0);
  expect(await answer).toEqual({ kind: "started", cloud: "session_01Chunked" });
});
test("the_same_id_twice_starts_and_two_different_ids_fail_closed", async () => {
  const same = memoryWorld();
  const once = cloudAgent.start(same.call, PROMPT);
  same.child.emit(VIEW.trimEnd());
  same.child.emit("View: https://claude.ai/code/session_01Chunked");
  same.child.exit(0);
  expect(await once).toEqual({ kind: "started", cloud: "session_01Chunked" });
  const two = memoryWorld();
  const twice = cloudAgent.start(two.call, PROMPT);
  two.child.emit(VIEW.trimEnd());
  two.child.emit("View: https://claude.ai/code/session_01Other");
  two.child.exit(0);
  expect(await twice).toEqual({ kind: "refused", reason: "no-cloud-id" });
});
test("a_trust_line_after_the_id_is_ignored", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.start(w.call, PROMPT);
  w.child.emit(VIEW.trimEnd());
  w.child.emit("Do you trust the files in this folder?");
  w.child.exit(0);
  expect(await answer).toEqual({ kind: "started", cloud: "session_01Chunked" });
  expect(w.child.stopped).toBe(false);
});
test("a_start_or_follow_up_stopped_on_its_wait_answers_only_once_its_process_is_gone", async () => {
  for (const kind of ["start", "followUp", "trust"] as const) {
    const w = memoryWorld();
    const { promise: dying, resolve: die } = Promise.withResolvers<void>();
    w.child.dying = dying;
    let answered = false;
    const answer = (
      kind === "followUp"
        ? cloudAgent.followUp(w.call, "session_01abc", "lodge: a follow-up")
        : cloudAgent.start(w.call, PROMPT)
    ).then(() => {
      answered = true;
    });
    if (kind === "trust") w.child.emit("Do you trust the files in this folder?");
    else w.timers.advance(60_000);
    await settle();
    expect(w.child.stopped).toBe(true);
    expect(answered).toBe(false);
    die();
    await answer;
  }
});
test("a_follow_up_runs_in_a_folder_of_its_own_made_private_and_empty", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.followUp(w.call, "session_01abc", "lodge: a follow-up");
  w.child.emit('{"ok":true}');
  w.child.exit(0);
  expect(await answer).toBe(true);
  expect(w.spawned[0]?.cwd).toBe(w.call.folder);
  expect(statSync(w.call.folder).mode & 0o777).toBe(0o700);
  expect(readdirSync(w.call.folder)).toEqual([]);
  const full = memoryWorld("full");
  mkdirSync(full.call.folder);
  writeFileSync(join(full.call.folder, "runner.json"), "{}");
  await expect(cloudAgent.followUp(full.call, "session_01abc", "x")).rejects.toThrow("not empty");
  expect(full.spawned).toEqual([]);
});
