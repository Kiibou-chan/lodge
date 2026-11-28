import { afterEach, expect, type Mock, spyOn, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { CLOSE, frame } from "#core";
import { alive } from "./agent-world.ts";
import { BRIEF, SESSION_TOKEN, settle, start } from "./daemon-world.ts";
import { cleanup, TOKEN } from "./runner-io.ts";
import { serveWorld } from "./serve-world.ts";

afterEach(cleanup);
const { served, record } = serveWorld();
const listeners = () =>
  (["SIGINT", "SIGTERM", "SIGHUP"] as const).map((signal) => process.listenerCount(signal));
type Served = ReturnType<typeof served>;

// A session started and replied to; with a stubborn grandchild, that one now catches SIGTERM.
async function running(s: Served) {
  await s.handshake();
  const replied = s.frame("reply");
  s.last().pair.b.send(frame(start()));
  await replied;
  return record();
}
// Runs the fake timers on until the group of `pid` has had SIGKILL, and says whether serve
// answered before that.
async function untilKilled(s: Served, kill: Mock<typeof process.kill>, pid: number) {
  const killed = () => kill.mock.calls.some(([to, name]) => to === -pid && name === "SIGKILL");
  let early = false;
  void s.serving.then(() => {
    early = !killed();
  });
  for (let i = 0; i < 200 && !killed(); i++) {
    s.timers.advance(100);
    await settle();
  }
  return { killed: killed(), early };
}
let kill: Mock<typeof process.kill> | null = null;
afterEach(() => {
  kill?.mockRestore();
  kill = null;
});
// The process group of a live pid.
const group = (pid: number) => {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
  return Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[2]);
};
const spyKill = () => {
  kill = spyOn(process, "kill");
  return kill;
};

// SIGHUP is the closed terminal, whose default would end the runner and leave its sessions running.
test.each(["SIGINT", "SIGTERM", "SIGHUP"] as const)(
  "%s_closes_the_link_leaves_no_timer_or_listener_and_exits_0",
  async (signal) => {
    const before = listeners();
    const s = served();
    await s.handshake();
    expect(listeners()).toEqual(before.map((n) => n + 1));
    // A dropped frame schedules the junk count's minute.
    s.last().pair.b.send(frame({ type: "stop", session: "r-zzzzzz" }));
    expect(s.timers.count).toBeGreaterThan(1);
    process.emit(signal);
    expect(await s.serving).toBe(0);
    expect(s.last().pair.closed).toEqual({
      code: CLOSE.stopping,
      reason: "the runner is stopping",
    });
    expect(s.timers.count).toBe(0);
    expect(listeners()).toEqual(before);
  },
);
// Only a process shows that its group is gone before serve returns.
test("sigterm_ends_every_sessions_process_before_serve_returns", async () => {
  const s = served({ replies: ["ready"] });
  const { pid } = await running(s);
  expect(alive(pid)).toBe(true);
  process.emit("SIGTERM");
  expect(await s.serving).toBe(0);
  expect(alive(pid)).toBe(false);
  expect(s.last().got.map((m) => m.type)).toEqual(["hello", "started", "reply", "exited"]);
  expect(s.last().pair.closed?.code).toBe(CLOSE.stopping);
  const outside = JSON.stringify(s.lines);
  for (const secret of [TOKEN, SESSION_TOKEN, BRIEF]) expect(outside).not.toContain(secret);
});
// Only a process shows a group member that ignores SIGTERM getting SIGKILL before serve returns.
test("a_group_member_ignoring_sigterm_has_had_sigkill_before_serve_returns", async () => {
  const kill = spyKill();
  const s = served({ grandchildIgnoresTerm: true });
  const { pid } = await running(s);
  process.emit("SIGTERM");
  const ended = await untilKilled(s, kill, pid);
  expect(await s.serving).toBe(0);
  expect(ended).toEqual({ killed: true, early: false });
});
test("a_second_signal_during_shutdown_is_swallowed_and_the_member_still_gets_sigkill", async () => {
  const kill = spyKill();
  const before = listeners();
  const s = served({ grandchildIgnoresTerm: true });
  const { pid } = await running(s);
  process.emit("SIGTERM");
  await settle();
  expect(listeners()).toEqual(before.map((n) => n + 1));
  process.emit("SIGINT");
  process.emit("SIGTERM");
  s.timers.advance(5_000);
  await settle();
  expect(listeners()).toEqual(before.map((n) => n + 1));
  const ended = await untilKilled(s, kill, pid);
  expect(await s.serving).toBe(0);
  expect(ended).toEqual({ killed: true, early: false });
  expect(s.lines.filter((l) => l === "err: stopping: ending every session")).toHaveLength(1);
  expect(listeners()).toEqual(before);
});
// Only a process shows a member outliving its main process past the drain.
test("a_group_whose_main_process_ended_on_its_own_gets_sigkill_before_its_exit_is_reported", async () => {
  const kill = spyKill();
  const s = served({ grandchildIgnoresTerm: true, halfLineExit: true });
  await s.handshake();
  const exited = s.frame("exited");
  s.last().pair.b.send(frame(start()));
  // The fake exits after a half line, so no reply announces it; its record does.
  for (let i = 0; i < 400 && !existsSync(s.recordPath); i++) await Bun.sleep(5);
  const { pid, grandchild } = record();
  const termed = () => kill.mock.calls.some(([to, name]) => to === -pid && name === "SIGTERM");
  for (let i = 0; i < 400 && !termed(); i++) await Bun.sleep(5);
  let done = false;
  void exited.then(() => {
    done = true;
  });
  for (let i = 0; i < 30 && !done; i++) {
    s.timers.advance(100);
    await settle();
  }
  expect([done, alive(grandchild)]).toEqual([false, true]);
  expect((await untilKilled(s, kill, pid)).killed).toBe(true);
  await exited;
  process.emit("SIGTERM");
  expect(await s.serving).toBe(0);
});
test("a_signal_during_backoff_ends_the_live_session_and_never_reconnects", async () => {
  const s = served();
  const { pid } = await running(s);
  s.last().pair.b.close(1006, "");
  s.timers.advance(500);
  expect(s.opened).toHaveLength(1);
  expect(alive(pid)).toBe(true);
  process.emit("SIGTERM");
  expect(await s.serving).toBe(0);
  expect(alive(pid)).toBe(false);
  s.timers.advance(600_000);
  expect(s.opened).toHaveLength(1);
});
// Only a process shows a say during shutdown leaving no child behind.
test("a_say_during_shutdown_is_neither_written_nor_relayed_and_leaves_no_child", async () => {
  const kill = spyKill();
  const s = served({ grandchildIgnoresTerm: true });
  const { pid, grandchild } = await running(s);
  // The SIGKILL to the group reaches the grandchild; its end after that is the kernel's, not awaited.
  expect(group(grandchild)).toBe(pid);
  process.emit("SIGTERM");
  s.last().pair.b.send(
    frame({ type: "say", session: "r-aaaaaa", upTo: 4, text: "One more thing.", cloud: null }),
  );
  const ended = await untilKilled(s, kill, pid);
  expect(await s.serving).toBe(0);
  expect(ended).toEqual({ killed: true, early: false });
  expect(alive(pid)).toBe(false);
  expect(s.last().got.map((m) => m.type)).toEqual(["hello", "started", "reply", "exited"]);
});
