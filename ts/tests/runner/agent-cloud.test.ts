import { expect, test } from "bun:test";
import { CLOUD_ARGUMENT_LIMIT } from "#core";
import {
  bunSpawner,
  type CloudCall,
  cloudAgent,
  cloudFollowUpArgs,
  cloudIdOf,
  cloudStartArgs,
  Refused,
  type Spawner,
  splitLines,
} from "#runner";
import { agentWorld, alive, FAKE_CLAUDE } from "./agent-world.ts";
import { FakeTimers } from "./fake-timers.ts";
import { MemoryChild, type Spawned } from "./memory-child.ts";

const world = agentWorld();
const VIEW =
  "\u001b[1mView:\u001b[22m \u001b[4mhttps://claude.ai/code/session_01Chunked?x=1\u001b[24m\r\n";
const PROMPT = "lodge: session r-aaaaaa on task k-bbbbbb; a synthetic prompt.";

function memoryWorld(): {
  call: CloudCall;
  timers: FakeTimers;
  spawned: (Spawned & { how: "pipe" | "terminal" })[];
  child: MemoryChild;
  abort(): void;
} {
  const timers = new FakeTimers();
  const child = new MemoryChild();
  const spawned: (Spawned & { how: "pipe" | "terminal" })[] = [];
  const spawner: Spawner = {
    pipe(argv, cwd, env) {
      spawned.push({ argv, cwd, env, how: "pipe" });
      return child;
    },
    terminal(argv, cwd, env) {
      spawned.push({ argv, cwd, env, how: "terminal" });
      return child;
    },
  };
  const controller = new AbortController();
  const call: CloudCall = {
    spawner,
    timers,
    signal: controller.signal,
    folder: "/srv/one",
    executable: ["/opt/example/claude"],
    env: { HOME: "/home/example" },
  };
  return { call, timers, spawned, child, abort: () => controller.abort() };
}
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise<void>((resolve) => setImmediate(resolve));
}

test("a_prompt_starting_with_a_dash_stays_inside_the_cloud_argument", () => {
  expect(cloudStartArgs("--dangerously-skip-permissions now")).toEqual([
    "--cloud=--dangerously-skip-permissions now",
  ]);
});
test("a_follow_up_text_starting_with_a_dash_comes_after_the_end_of_options", () => {
  expect(cloudFollowUpArgs("session_01abc", "-p --model x")).toEqual([
    "-p",
    "--cloud",
    "session_01abc",
    "--output-format",
    "json",
    "--",
    "-p --model x",
  ]);
});
test("a_cloud_id_with_a_newline_a_space_or_a_leading_dash_is_refused_before_spawning", async () => {
  for (const bad of ["session_01abc\n", "session_01 abc", "-session_01abc", "--help"]) {
    const w = memoryWorld();
    expect(() => cloudFollowUpArgs(bad, "lodge: a text")).toThrow("cloud ID");
    await expect(cloudAgent.followUp(w.call, bad, "lodge: a text")).rejects.toThrow("cloud ID");
    expect(w.spawned).toEqual([]);
  }
});
test("a_cloud_argument_over_120_KiB_of_UTF_8_is_refused_brief_too_long_counted_in_bytes", async () => {
  const room = CLOUD_ARGUMENT_LIMIT - "--cloud=".length;
  expect(cloudStartArgs("a".repeat(room))[0]).toHaveLength(CLOUD_ARGUMENT_LIMIT);
  // Under the limit in characters, three times over it in bytes.
  const euros = "€".repeat(room / 3 + 1);
  expect(euros.length).toBeLessThan(CLOUD_ARGUMENT_LIMIT);
  for (const prompt of ["a".repeat(room + 1), euros]) {
    expect(() => cloudStartArgs(prompt)).toThrow(Refused);
    const w = memoryWorld();
    const refused = await cloudAgent.start(w.call, prompt).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(Refused);
    expect((refused as Refused).reason).toBe("brief-too-long");
    expect(w.spawned).toEqual([]);
  }
});
test("the_view_line_gives_the_cloud_id_and_nothing_else_does", () => {
  expect(cloudIdOf(VIEW.trimEnd())).toBe("session_01Chunked");
  expect(cloudIdOf("View: https://claude.ai/code/session_01abc")).toBe("session_01abc");
  for (const line of [
    "Created cloud session: View: https://claude.ai/code/session_01abc",
    "Resume with: claude --teleport session_01abc",
    "View: https://claude.ai/code/session_01abc trailing",
    `View: https://claude.ai/code/session_${"a".repeat(65)}`,
    "View: https://claude.ai/code/session_01-abc",
  ])
    expect(cloudIdOf(line)).toBeNull();
});
test("the_id_is_read_from_coloured_output_split_across_chunks_and_nothing_is_typed", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.start(w.call, PROMPT);
  const split = splitLines();
  const output = `\u001b[1mCreated cloud session:\u001b[22m a synthetic task\r\n${VIEW}`;
  for (const chunk of [output.slice(0, 50), output.slice(50, 71), output.slice(71)])
    for (const line of split(chunk)) w.child.emit(line);
  w.child.exit(0);
  expect(await answer).toEqual({ kind: "started", cloud: "session_01Chunked" });
  expect(w.spawned).toEqual([
    {
      argv: ["/opt/example/claude", `--cloud=${PROMPT}`],
      cwd: "/srv/one",
      env: { HOME: "/home/example" },
      how: "terminal",
    },
  ]);
  expect(w.child.written).toEqual([]);
  expect(w.child.stopped).toBe(false);
});
test("the_trust_question_answers_untrusted_folder_and_stops_the_process", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.start(w.call, PROMPT);
  w.child.emit("\u001b[1mDo you trust the files in this folder?\u001b[22m");
  expect(await answer).toEqual({ kind: "refused", reason: "untrusted-folder" });
  expect(w.child.stopped).toBe(true);
  expect(w.child.written).toEqual([]);
});
test("sixty_seconds_without_an_id_answer_no_cloud_id_and_stop_the_process", async () => {
  const w = memoryWorld();
  let answered: unknown = null;
  void cloudAgent.start(w.call, PROMPT).then((a) => {
    answered = a;
  });
  w.child.emit("Created cloud session: a synthetic task");
  w.timers.advance(59_999);
  await settle();
  expect(answered).toBeNull();
  w.timers.advance(1);
  await settle();
  expect(answered).toEqual({ kind: "refused", reason: "no-cloud-id" });
  expect(w.child.stopped).toBe(true);
  expect(w.timers.count).toBe(0);
});
test("an_exit_without_an_id_answers_no_cloud_id_at_once", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.start(w.call, PROMPT);
  w.child.emit("Error: something the agent wrote");
  w.child.exit(1);
  expect(await answer).toEqual({ kind: "refused", reason: "no-cloud-id" });
  expect(w.timers.count).toBe(0);
});
test("an_abort_stops_the_process_and_keeps_an_id_already_read", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.start(w.call, PROMPT);
  w.child.linger = true;
  w.child.emit(VIEW.trimEnd());
  await settle();
  w.abort();
  expect(await answer).toEqual({ kind: "started", cloud: "session_01Chunked" });
  expect(w.child.stopped).toBe(true);
});
test("a_follow_up_runs_in_print_mode_with_its_input_closed_and_answers_by_its_json", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.followUp(w.call, "session_01abc", "lodge: a follow-up");
  w.child.emit('{"ok":true,"session_id":"session_01abc","url":"https://claude.ai/code/x"}');
  w.child.exit(0);
  expect(await answer).toBe(true);
  expect(w.spawned[0]?.how).toBe("pipe");
  expect(w.spawned[0]?.argv).toEqual([
    "/opt/example/claude",
    ...cloudFollowUpArgs("session_01abc", "lodge: a follow-up"),
  ]);
  expect(w.child.inputEnded).toBe(true);
});
test("a_follow_up_whose_json_is_not_ok_answers_false", async () => {
  for (const [lines, code] of [
    [['{"ok":false,"error":"no such session"}'], 0],
    [["not json"], 0],
    [['{"ok":true}'], 1],
    [[], 0],
  ] as const) {
    const w = memoryWorld();
    const answer = cloudAgent.followUp(w.call, "session_01abc", "lodge: a follow-up");
    for (const line of lines) w.child.emit(line);
    w.child.exit(code);
    expect(await answer).toBe(false);
  }
});
test("a_follow_up_with_no_answer_in_sixty_seconds_answers_false_and_stops", async () => {
  const w = memoryWorld();
  const answer = cloudAgent.followUp(w.call, "session_01abc", "lodge: a follow-up");
  w.timers.advance(60_000);
  expect(await answer).toBe(false);
  expect(w.child.stopped).toBe(true);
});
// Only a real pseudo-terminal shows the fake `isTTY`, and only real processes show the terminal
// closed and the process gone once the start is answered.
test("a_cloud_start_and_a_follow_up_run_against_the_fake_claude", async () => {
  const timers = new FakeTimers();
  const call: CloudCall = {
    spawner: bunSpawner(timers, () => {}, { isFolder: () => true }),
    timers,
    signal: new AbortController().signal,
    folder: world.folder(),
    executable: FAKE_CLAUDE,
    env: world.env(),
  };
  expect(await cloudAgent.start(call, `-${PROMPT}`)).toEqual({
    kind: "started",
    cloud: "session_01Fake",
  });
  const started = world.record();
  expect(started.tty).toBe(true);
  expect(started.argv).toEqual([`--cloud=-${PROMPT}`]);
  expect(alive(started.pid)).toBe(false);
  expect(await cloudAgent.followUp(call, "session_01Fake", "-a text with a dash")).toBe(true);
  expect(world.record().argv).toEqual(cloudFollowUpArgs("session_01Fake", "-a text with a dash"));
});
