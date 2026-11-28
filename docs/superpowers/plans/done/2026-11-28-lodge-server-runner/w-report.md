# Step 4, wave 5: slice W, `lodge runner serve`

Model: Claude Opus 5.5 for every step (one builder, no subagents).
Worktree `server-runner-w`, branch `server-runner-w`, base `server-runner` at ac962b1, head 97172ae, pushed.
Status: done after one fix round; gate exit 0.

Commits: e8b8afd (client socket, one isFolder), a09f08c (serveRunner, stopAll waits for groups), 75f4a24 (the `serve` verb), 2bd5d74 (in-process e2e), 386bc85 (formatting), 97172ae (fix round).

## Built

- `ts/src/runner/websocket-link.ts`: `runnerUrl(server)` and `websocketLink(url, machine, nonce, events): Link`.
  It accepts only `wss://` or a loopback `ws://` URL equal to `runnerUrl(...)`, so no query, userinfo, or other path.
  It sends `Lodge-Machine` and `Lodge-Nonce` as its only headers, sets `perMessageDeflate: false`, closes a binary frame with 4002, and reports one close, ours if we closed first.
- `ts/src/runner/serve.ts`: `serveRunner(io, dial): Promise<number>`.
  It reconnects after 1 s, doubling to 60 s, and resets the wait after a link has been welcomed and up for 60 s.
  Codes 4001, 4003, 4004, and 4005 end serving with one sentence and exit 1; every other code reconnects.
  SIGINT and SIGTERM end every session's process group, close the link with 1001, cancel every timer, and exit 0.
  The listeners stay until serve answers, so a second signal during shutdown is ignored.
  A missing or broken config exits 2.
- `ts/src/runner/io.ts`: `RunnerIo`, moved out of `command.ts`, gains `isFolder` and `timers`.
- `ts/src/runner/command.ts`: the `serve` verb with a help line.
- `ts/src/runner/daemon.ts`: `halt` returns the stop promise, and `stopAll` resolves only once every group is empty or has had SIGKILL.
  Following a session lasts until its group is empty or killed, so a group whose main process exited on its own is waited for too.
- `ts/src/core/runner-close.ts`: the comment on `CLOSE.stopping` names either end.
- `ts/src/main.ts`: passes git's `isFolder` and main's one real-timers object (the one `runnersFor` gets) through `RunnerIo`.
- The two `isFolder` functions are now one, git's.
  `config-file.ts` lost its copy, and `spawn.ts` lost `runnerSpawner`, which existed only to inject it.
- `ts/src/runner/index.ts`: exports `runnerUrl`, `websocketLink`, `serveRunner`, and `type RunnerIo`.

## Tests, each with its failing-first line

- `ts/tests/runner/websocket-link.test.ts`, 8 tests.
  Failing first: `SyntaxError: Export named 'websocketLink' not found in module .../src/runner/index.ts`.
  The tests cover:
  - the URL mapping and the refused URLs;
  - the two headers and no deflate;
  - text frames and sends before open;
  - a binary frame closing with 4002;
  - one close report each way.
  One loopback test, commented "Only a socket shows what Bun itself puts on the upgrade", checks that the two headers are there and that `Sec-WebSocket-Extensions`, `Authorization`, and `Cookie` are absent.
- `ts/tests/runner/serve.test.ts` (link tests) and `ts/tests/runner/serve-stop.test.ts` (signal and process tests), 25 tests together, with the harness in `ts/tests/runner/serve-world.ts`.
  Failing first: `SyntaxError: Export named 'serveRunner' not found in module .../src/runner/index.ts`.
  The tests cover:
  - open arguments with no token anywhere;
  - waits of 1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000, 60000 on fake timers;
  - the reset after a steady minute;
  - nine reconnecting close codes;
  - 4001, 4003, and 4004 stopping with exit 1, their sentence, and no reopen in 600 s;
  - a wrong server proof giving 4005 with no hello and no retry;
  - a missing config giving exit 2;
  - SIGINT and SIGTERM, each leaving no timer or listener behind;
  - SIGTERM ending a real fake-claude process before serve returns;
  - a group member that ignores SIGTERM getting SIGKILL before serve returns.

  That last test failed first with kill calls `[[-pid,"SIGTERM"],[-pid,0]...]` and no SIGKILL, because `stopAll` did not wait for `child.stop()`, so `cancelAll` cancelled the spawner's poll.
  That is a real bug, fixed in `daemon.ts`.
  The test waits for the grandchild's SIGTERM handler (SigCgt bit 15 in `/proc/<pid>/status`) before it signals.
  Mutation checks were caught: FINAL without `replaced`, no STEADY reset, no `stopAll`, no `cancelAll`, and no `process.off`.
- `ts/tests/runner/command.test.ts`: `serve_takes_no_argument_and_without_a_config_says_to_register`, and the help test now matches whole verb lines.
  It used to pass on `serve` as a substring of `server-url`.
  Failing first: `(fail) help_lists_the_verbs` and `(fail) serve_takes_no_argument_...`.
- `ts/tests/e2e/runner-in-process.test.ts`, 1 test.
  It starts from the real `world()` (SQLite in memory) with a task assigned to ada and a `machine-code`.
  Then `runnerCommand register` runs against `w.fetch`, the agents are switched to FAKE_CLAUDE, and `add-project` runs.
  `serveRunner`'s `dial` joins a `linkPair` to the real `runnerSocket` and hub.
  The session goes from `launch-read` and `session-launch` (started), to the reply in the thread, to `session-stop`, and the placement then reads `live: false`.
  SIGTERM then ends serve with exit 0.
  The spawner's record (`Bun.spawn` mock results) contains the agent pid, and none of the spawned pids is alive.
  The token and the task title are absent from all three logs.
  It was written after the code, so there is no honest failing-first line.
  As a mutation check, dialling as `m-zzzzzz` fails it with `error: never online`.

## Calls made, each with its cost if wrong

1. The signature is `serveRunner(io, dial)` with no timers parameter, because timers come from `io.timers`.
   The plan's three-parameter signature was not used.
   Cost if wrong: one call site and a test helper.
2. `RunnerIo` moved to `io.ts` and gains `isFolder` and `timers`.
   Cost: none beyond a re-export.
3. Exit codes are 0 after a signal, 1 after a final close, and 2 for a config error.
   Cost: a service manager's restart rule would need changing.
4. FINAL holds 4001, 4003, 4004, and 4005.
   4005 counts because a revoked or unknown machine at connect gets a proof that no key matches, so retrying would loop.
   The cost if 4005 should retry: a runner whose server merely restored a backup stays down until restarted.
5. STEADY is 60 s: the backoff resets only after a welcomed link has stayed up a minute, so a flapping link keeps backing off.
   Cost: a slower first reconnect after a short-lived link.
6. The close reason is logged through `oneLine`.
   Cost: none.
7. The runner's own stop closes with `CLOSE.stopping` (1001) and "the runner is stopping", and the comment on `CLOSE.stopping` says "The closing end, server or runner, is stopping."
   Cost: none.
8. `stopAll` waits for every group to end, including groups of sessions that already sent `exited`, because following a session now lasts until its group is gone.
   Cost: shutdown takes up to 10 s per stubborn group, which is the point.
9. `owned(timers)` lets serve cancel everything it scheduled.
   Cost: none.
10. serve draws random bytes from `crypto.getRandomValues`.
    Cost: none.
11. Log lines go to standard error.
    Cost: none.
12. A second signal during shutdown is ignored: the listeners stay registered until just before serve answers, and `signalled` returns at once while ending.
    Cost: an impatient Ctrl-C twice does not force-quit; SIGKILL still works.
13. The socket maker parameter is named `dial`, because the structure call check reads any `open(...)` call as a file write.
    Cost: none.
14. The real timers have one home in `main.ts` (core must stay pure).
    The test-only `REAL_TIMERS` in `tests/runner/fake-timers.ts` stays.
15. One loopback socket test (`websocket-link.test.ts`, `over_loopback_the_upgrade_carries_the_two_headers_and_no_extension`) under the coordinator's allowance of exactly one, against plan section 7 ("No test opens a socket"), for the author's list.
    Only a socket shows what Bun itself puts on the upgrade: that `Lodge-Machine` and `Lodge-Nonce` arrive and that no `Sec-WebSocket-Extensions`, `Authorization`, or `Cookie` header does.
    Cost if wrong: one loopback listener in the unit suite (the file runs in 0.14 s), or the check moves to K2.
16. The fake agent with `grandchildIgnoresTerm` writes its record only once the grandchild catches SIGTERM, so tests no longer race its handler.
    Cost: none; the spawn tests that use it pass unchanged.

## Gate

`flock heavy.lock sh scripts/check-ts.sh` exit 0, at 386bc85.
biome, tsc, depcruise (614 modules, 2407 dependencies, no violations), and knip are clean.
`bun test`: 3591 pass, 0 fail, 314 files, 35.52 s; the whole gate took 47 s.
The three slowest files under the full run are `tests/api/challenge-limit.test.ts` at 2.31 s, `tests/e2e/hook-reports.test.ts` at 2.28 s, and `tests/hook/entrypoint.test.ts` at 2.13 s.
My files: `serve.test.ts` 1.25 s under the full run (about 0.19 s alone), `websocket-link.test.ts` 0.14 s, and `runner-in-process.test.ts` 0.07 s.

## Real binary, run here

A scratch XDG config with server `http://127.0.0.1:9` (closed) was used.
The run was `bun src/main.ts runner serve` under `systemd-run --user --scope -p MemoryMax=2G` and `timeout`, with SIGTERM after 4 s.
It exited 0, and standard error read:
- `link closed (1006): Failed to connect` three times (at 0 s, 1 s, and 3 s);
- `stopping: ending every session`.
No process was left afterwards.

## Not done

- No real-socket run against a real `lodge serve`; that is the coordinator's check below.

## For the coordinator's real-binary check

```sh
export PATH=<tools>/bin:$PATH
cd <worktree>/ts
d=$(mktemp -d); mkdir -p "$d/xdg" "$d/home" "$d/work"
# 1. a local server (as the server slice's own check starts it), listening on http://127.0.0.1:<port>
# 2. on its page, issue a machine code, then:
printf '%s\n' '<code>' | env -i PATH="$PATH" HOME="$d/home" XDG_CONFIG_HOME="$d/xdg" bun src/main.ts runner register http://127.0.0.1:<port>
printf '[server]\nurl = "http://127.0.0.1:<port>"\nproject = "work"\n' > "$d/work/.lodge.toml"
env -i PATH="$PATH" HOME="$d/home" XDG_CONFIG_HOME="$d/xdg" bun src/main.ts runner add-project work "$d/work"
# point agents.claude-code.executable in $d/xdg/lodge/runner.json at the fake: [bun, <worktree>/ts/tests/fixtures/fake-claude.ts]
systemd-run --user --scope -p MemoryMax=2G env -i PATH="$PATH" HOME="$d/home" XDG_CONFIG_HOME="$d/xdg" timeout -s KILL 300 bun src/main.ts runner serve & pid=$!
# launch a session on the page, see the reply, stop it; then:
kill -TERM <bun pid>; wait $pid; echo "exit $?"   # expect 0 and "stopping: ending every session"
rm -rf "$d"
```

## Also seen

- Bun's client turns close code 1001 into 1000, while 4004 arrives intact.
  Through Bun, the runner never sees the server's 1001 "stopping"; both reconnect, so behaviour is the same.
- `await server.stop(true)` hung in a test once the client had gone, so the loopback test uses `void server.stop(true)`.
- The client socket sets no maximum payload; Bun's client has no option for it that I found.
  A hostile server could send a huge text frame, and only the frame parser's own limits apply after it arrives.
- `REAL_TIMERS` in `tests/runner/fake-timers.ts` duplicates main's real timers for tests.
- `daemon.ts` is at 300 lines after the fix round, at the limit; its next change needs a split first.
- The old help test passed for any verb that is a substring of `register <server-url>`.
- `hub.online(person)` takes the person.
  The in-process test first called it without one and timed out at run time, before tsc had been run on it.
- The structure call check reads any identifier `open(...)` as a file write, which is a false positive for a parameter named `open`.
- The serve test file costs about 1.2 s under a fully loaded run, mostly the two real-process tests.

## Fix round

Review: `w-review.md`, merge after fixes, 1 Important and 5 Minor; all six handled in 97172ae.

- I-1, a second signal killed the runner mid-shutdown: `serve.ts` now removes the listeners just before `resolve(code)`.
  Test `a_second_signal_during_shutdown_is_swallowed_and_the_member_still_gets_sigkill`: a stubborn group, SIGTERM, then SIGINT and SIGTERM again; the listener counts stay one above the start until serve answers, there is one "stopping" line, SIGKILL comes before serve answers, and exit is 0.
  Failing first: `error: expect(received).toEqual(expected)` with listener counts `[0, 0]` against `[1, 1]`.
  Call 12 is corrected in place.
- M-2, confirmed by test: a group whose main process exited on its own and passed its 1 s drain was not awaited, and `cancelAll` cancelled its SIGKILL poll.
  Fix: `follow` in `daemon.ts` ends with `await halt(entry)` (idempotent with the spawner's own end), so the session's entry in `following` lasts until its group is empty or killed, and `stopAll` waits for it.
  Test `a_group_whose_main_process_ended_on_its_own_still_gets_sigkill_on_stop` (`halfLineExit` with a stubborn grandchild, `exited` sent, grandchild alive, then SIGTERM).
  Failing first, before the fix: `Expected: false, Received: true` on `early`, so serve answered before any SIGKILL; the final form of the test fails with `error: expect(received).toEqual(expected)` when the fix is removed.
- M-3: the e2e now launches a second session after the first is stopped and sends SIGTERM while it runs; the second process is gone, the runner logged its end line, and no spawned pid is alive.
  A mutation of `await runner.stopAll()` into `void runner.stopAll()` fails it (`Expected length: 1, Received length: 0` for the end line); before, that mutation passed.
- M-4: `a_signal_during_backoff_ends_the_live_session_and_never_reconnects`: link closed from the far end, SIGTERM 0.5 s into the 1 s wait, exit 0, the process gone, and no open in the next 600 s.
  It passed on first run, since the path was right; removing both `waiting()` and `timers.cancelAll()` fails it (`toHaveLength`).
  Removing `waiting()` alone does not, because `cancelAll` also cancels the reconnect timer.
- M-5: `CLOSE.stopping` now reads "The closing end, server or runner, is stopping."
- M-1: recorded as call 15.

To stay under 300 lines, `serve.test.ts` was split into the link tests and `serve-stop.test.ts`, with the harness in `serve-world.ts`.

Gate after the fix round, under the lock: exit 0 in 45 s.
`bun test`: 3594 pass, 0 fail, 315 files, 35.35 s; depcruise found no violations across 616 modules.
