import { expect, test } from "bun:test";
import { bunSpawner, type Child, userMessage } from "#runner";
import { agentWorld, alive, FAKE_CLAUDE, gone } from "./agent-world.ts";
import { FakeTimers } from "./fake-timers.ts";

const world = agentWorld();

function spawner(timers = new FakeTimers()): {
  spawn: ReturnType<typeof bunSpawner>;
  log: string[];
} {
  const log: string[] = [];
  return { spawn: bunSpawner(timers, (line) => log.push(line)), log };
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
  const { spawn } = spawner();
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env({ grandchild: true }));
  const lines = child.lines()[Symbol.asyncIterator]();
  child.write(userMessage("one"));
  await next(lines);
  const grandchild = world.record().grandchild ?? 0;
  expect(alive(grandchild)).toBe(true);
  await child.stop();
  expect(await child.exited).toBeNull();
  expect(await gone(grandchild)).toBe(true);
});
test("stop_kills_the_group_after_ten_seconds_on_the_timer", async () => {
  const timers = new FakeTimers();
  const { spawn, log } = spawner(timers);
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env({ ignoreTerm: true }));
  const lines = child.lines()[Symbol.asyncIterator]();
  child.write(userMessage("one"));
  await next(lines);
  const pid = world.record().pid;
  let stopped = false;
  const stopping = child.stop().then(() => {
    stopped = true;
  });
  for (let i = 0; i < 100 && !world.record().term; i += 1) await Bun.sleep(10);
  expect(world.record().term).toBe(true);
  timers.advance(9_999);
  await Bun.sleep(50);
  expect(stopped).toBe(false);
  expect(alive(pid)).toBe(true);
  timers.advance(1);
  await stopping;
  expect(await gone(pid)).toBe(true);
  expect(log).toContain("killed after 10 s");
});
test("stop_after_exit_does_nothing", async () => {
  const timers = new FakeTimers();
  const { spawn } = spawner(timers);
  const child = spawn.pipe([...FAKE_CLAUDE, "-p"], world.folder(), world.env());
  child.endInput();
  await child.exited;
  await child.stop();
  expect(timers.count).toBe(0);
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
  child.write("typed text");
  expect(log.join("\n")).toContain("terminal input ignored");
  expect(log.join("\n")).not.toContain("typed text");
});
