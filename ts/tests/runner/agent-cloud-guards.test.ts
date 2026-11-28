import { expect, test } from "bun:test";
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cloudAgent, splitLines } from "#runner";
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
// Claude Code 2.1.332's start prints these three lines, each ended by a carriage return and a
// newline; the title is the service's own.
const VERIFIED = "https://claude.ai/code/session_01Verified?from=cli&m=0";
function startOutput(title: string, resume = "session_01Verified"): string {
  return `Created cloud session: ${title}\r\nView: ${VERIFIED}\r\nResume with: claude --teleport ${resume}\r\n`;
}
async function started(output: string) {
  const w = memoryWorld();
  const answer = cloudAgent.start(w.call, PROMPT);
  for (const line of splitLines()(output)) w.child.emit(line);
  w.child.exit(0);
  return answer;
}
test("the_three_start_lines_give_the_view_line's_id_and_the_resume_line_is_not_read", async () => {
  const ok = { kind: "started", cloud: "session_01Verified" } as const;
  expect(await started(startOutput("A synthetic title"))).toEqual(ok);
  // A Resume line naming another ID is no second ID: only a View line names one.
  expect(await started(startOutput("A synthetic title", "session_01Other"))).toEqual(ok);
});
// A View line is read at the start of a line or after a carriage return inside it, so a title
// holding View text mid-line is ignored; one holding a carriage return and then View text names a
// second ID, and two different IDs fail closed.
test("a_title_holding_view_text_mid_line_is_ignored_and_after_a_carriage_return_fails_closed", async () => {
  const mid = "Fix View: https://claude.ai/code/session_01Title";
  expect(await started(startOutput(mid))).toEqual({
    kind: "started",
    cloud: "session_01Verified",
  });
  const returned = "Fix\rView: https://claude.ai/code/session_01Title";
  expect(await started(startOutput(returned))).toEqual({
    kind: "refused",
    reason: "no-cloud-id",
  });
});
// Claude Code 2.1.332's follow-up answer and its answer for a malformed ID.
test("the_follow_up_answers_of_the_real_cli_are_read_as_queued_and_not_queued", async () => {
  for (const [line, code, queued] of [
    [`{"ok":true,"session_id":"session_01Verified","url":"${VERIFIED}"}`, 0, true],
    ['{"ok":false,"session_id":"session_bad","error":"invalid session ID"}', 1, false],
  ] as const) {
    const w = memoryWorld();
    const answer = cloudAgent.followUp(w.call, "session_01Verified", "-a text with a dash");
    w.child.emit(line);
    w.child.exit(code);
    expect(await answer).toBe(queued);
  }
});
