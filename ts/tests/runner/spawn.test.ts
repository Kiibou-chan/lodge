// Every case but one spawns: the spawner is the one place a real process, its pipes, and its group live.
import { expect, test } from "bun:test";
import type { Timers } from "#core";
import { bunSpawner, type Child, ERROR_TAIL, userMessage } from "#runner";
import { agentWorld, alive, FAKE_CLAUDE } from "./agent-world.ts";
import { FakeTimers, REAL_TIMERS } from "./fake-timers.ts";

const world = agentWorld();

function spawner(
  timers: Timers = new FakeTimers(),
  options: Partial<Parameters<typeof bunSpawner>[2]> = {},
): {
  spawn: ReturnType<typeof bunSpawner>;
  log: string[];
} {
  const log: string[] = [];
  const spawn = bunSpawner(timers, (line) => log.push(line), {
    isFolder: () => true,
    ...options,
  });
  return { spawn, log };
}
async function until(lines: AsyncIterator<string>, type: string): Promise<void> {
  while (JSON.parse(await next(lines)).type !== type);
}
async function next(lines: AsyncIterator<string>): Promise<string> {
  const step = await lines.next();
  if (step.done) throw new Error("no more lines");
  return step.value;
}
async function all(child: Child): Promise<string[]> {
  const seen: string[] = [];
  for await (const line of child.lines()) seen.push(line);
  return seen;
}

test("pipe_child_reads_standard_input_and_answers_by_line", async () => {
  const { spawn } = spawner();
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env());
  const lines = child.lines()[Symbol.asyncIterator]();
  child.write(userMessage("first"));
  expect(JSON.parse(await next(lines)).type).toBe("assistant");
  expect(JSON.parse(await next(lines))).toMatchObject({ type: "result", result: "reply 1" });
  child.endInput();
  expect(await child.exited).toBe(0);
  expect(world.record().inputs).toEqual([userMessage("first")]);
});
test("pipe_child_gets_only_the_environment_given", async () => {
  const { spawn } = spawner();
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), { ...world.env(), ONLY: "1" });
  child.endInput();
  expect(await child.exited).toBe(0);
  const env = world.record().env;
  expect(env).toContain("ONLY");
  expect(env).not.toContain("HOME");
  expect(env).not.toContain("PATH");
});
test("pipe_child_runs_in_the_folder_given", async () => {
  const { spawn } = spawner();
  const child = spawn.pipe(
    [process.execPath, "-e", "console.log(process.cwd())"],
    world.folder(),
    {},
  );
  expect(await all(child)).toEqual([world.folder()]);
});
test("a_line_of_300_kib_arrives_whole", async () => {
  const { spawn } = spawner();
  const child = spawn.pipe(
    [...FAKE_CLAUDE, "-p"],
    world.folder(),
    world.env({ bigReply: 300 * 1024 }),
  );
  child.write(userMessage("big"));
  child.endInput();
  const seen = await all(child);
  expect(seen).toHaveLength(2);
  expect(JSON.parse(seen[1] ?? "").result).toHaveLength(300 * 1024);
});
test("standard_error_keeps_a_bounded_tail_without_the_word_the_bound_cut", async () => {
  const { spawn } = spawner();
  const script =
    'process.stderr.write("abcdefgh ".repeat(1000) + "the last words\\n", () => process.exit(3))';
  const child = spawn.pipe([process.execPath, "-e", script], world.folder(), {});
  expect(await child.exited).toBe(3);
  const tail = await child.errors();
  expect(tail.length).toBeLessThanOrEqual(ERROR_TAIL);
  expect(tail.length).toBeGreaterThan(ERROR_TAIL - 20);
  expect(tail.endsWith("the last words\n")).toBe(true);
  expect(tail.startsWith("abcdefgh ")).toBe(true);
});
test("half_a_line_at_exit_is_dropped", async () => {
  const { spawn } = spawner();
  const child = spawn.pipe(
    [...FAKE_CLAUDE, "-p"],
    world.folder(),
    world.env({ halfLineExit: true }),
  );
  child.write(userMessage("one"));
  const seen = await all(child);
  expect(seen).toHaveLength(1);
  expect(JSON.parse(seen[0] ?? "").type).toBe("assistant");
  expect(await child.exited).toBe(0);
});
test("write_after_exit_is_ignored_and_logged_by_kind", async () => {
  const { spawn, log } = spawner();
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env());
  child.endInput();
  await child.exited;
  child.write("a message body");
  child.endInput();
  expect(log.join("\n")).toContain("write after exit ignored");
  expect(log.join("\n")).not.toContain("a message body");
});
test("stop_ends_the_child_and_its_group", async () => {
  // Real timers: a dying grandchild stays a zombie until the next real poll finds it gone.
  const { spawn } = spawner(REAL_TIMERS);
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env({ grandchild: true }));
  const lines = child.lines()[Symbol.asyncIterator]();
  child.write(userMessage("one"));
  await next(lines);
  const grandchild = world.record().grandchild ?? 0;
  expect(alive(grandchild)).toBe(true);
  await child.stop();
  expect(await child.exited).toBeNull();
  expect(alive(grandchild)).toBe(false);
});
test("stop_kills_the_group_after_ten_seconds_on_the_timer", async () => {
  const timers = new FakeTimers();
  const { spawn, log } = spawner(timers);
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env({ ignoreTerm: true }));
  const lines = child.lines()[Symbol.asyncIterator]();
  child.write(userMessage("one"));
  await next(lines);
  const pid = world.record().pid;
  const stopping = child.stop();
  await until(lines, "term");
  timers.advance(9_999);
  expect(alive(pid)).toBe(true);
  expect(log).not.toContain("killed after 10 s");
  timers.advance(1);
  await stopping;
  expect(alive(pid)).toBe(false);
  expect(log).toContain("killed after 10 s");
});
test("natural_exit_ends_the_rest_of_the_group", async () => {
  const { spawn } = spawner();
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env({ grandchild: true }));
  child.write(userMessage("one"));
  child.endInput();
  // The grandchild holds standard output, so the lines end only once it is gone.
  expect(await all(child)).toHaveLength(2);
  expect(await child.exited).toBe(0);
  expect(alive(world.record().grandchild ?? 0)).toBe(false);
});
test("stop_after_exit_kills_what_is_left_of_the_group_after_ten_seconds", async () => {
  const timers = new FakeTimers();
  const { spawn, log } = spawner(timers);
  const child = spawn.pipe(
    [...FAKE_CLAUDE, "-p"],
    world.folder(),
    world.env({ grandchildIgnoresTerm: true }),
  );
  const lines = child.lines()[Symbol.asyncIterator]();
  await until(lines, "grandchild");
  child.endInput();
  expect(await child.exited).toBe(0);
  const grandchild = world.record().grandchild ?? 0;
  const stopping = child.stop();
  timers.advance(9_999);
  expect(alive(grandchild)).toBe(true);
  timers.advance(1);
  await stopping;
  expect(log).toContain("killed after 10 s");
  expect((await lines.next()).done).toBe(true);
  expect(alive(grandchild)).toBe(false);
});
test("a_failed_kill_is_logged_and_not_thrown", async () => {
  const timers = new FakeTimers();
  const { spawn, log } = spawner(timers, {
    kill: (pid, name) => {
      if (name === "SIGKILL") throw Object.assign(new Error("not permitted"), { code: "EPERM" });
      process.kill(pid, name);
    },
  });
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env({ ignoreTerm: true }));
  const lines = child.lines()[Symbol.asyncIterator]();
  child.write(userMessage("one"));
  await next(lines);
  void child.stop();
  await until(lines, "term");
  expect(() => timers.advance(10_000)).not.toThrow();
  expect(log).toContain("signal failed: EPERM");
});
test("a_line_over_the_limit_ends_the_session_with_a_named_reason", async () => {
  const { spawn, log } = spawner(new FakeTimers(), { lineLimit: 64 * 1024 });
  const child = spawn.pipe(
    [...FAKE_CLAUDE, "-p"],
    world.folder(),
    world.env({ bigReply: 300 * 1024 }),
  );
  child.write(userMessage("big"));
  expect(await all(child)).toEqual([]);
  expect(await child.exited).toBeNull();
  expect(log).toContain("output line over the limit; session ended");
  expect(child.cutOff()).toBe(true);
});
test("a_missing_folder_is_refused_as_a_missing_folder", () => {
  const { spawn } = spawner(new FakeTimers(), { isFolder: () => false });
  for (const start of [spawn.pipe, spawn.terminal])
    expect(() => start([...FAKE_CLAUDE, "-p"], "/srv/example/missing", {})).toThrow(
      "the session's folder does not exist",
    );
});
test("a_cloud_start_without_a_terminal_fails", async () => {
  const { spawn } = spawner();
  const child = spawn.pipe([...FAKE_CLAUDE, "--cloud=lodge: x"], world.folder(), world.env());
  expect(await child.exited).toBe(1);
  expect(world.record().tty).toBe(false);
});
test("terminal_child_sees_a_terminal_and_its_lines_arrive", async () => {
  const { spawn, log } = spawner();
  const child = spawn.terminal([...FAKE_CLAUDE, "--cloud=lodge: x"], world.folder(), world.env());
  const seen = await all(child);
  expect(await child.exited).toBe(0);
  expect(world.record().tty).toBe(true);
  expect(seen).toContain(
    "\u001b[1mView:\u001b[22m \u001b[4mhttps://claude.ai/code/session_01Fake?x=1\u001b[24m",
  );
  expect(await child.errors()).toBe("");
  child.write("typed text");
  expect(log.join("\n")).toContain("terminal input ignored");
  expect(log.join("\n")).not.toContain("typed text");
});
