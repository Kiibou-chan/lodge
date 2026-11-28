Counts: Critical 0, Important 1, Minor 5

# Step 4, slice W review: `lodge runner serve`

Reviewer: Claude Opus 5.5, one agent, no subagents.
Branch `server-runner-w` at 386bc85 against `server-runner` at ac962b1 (`git diff ac962b1...386bc85`).
Probes ran in a scratch copy of `ts/` under the session scratchpad (`node_modules` linked, not copied), each under `timeout`, the Bun ones under `systemd-run --user --scope -p MemoryMax=2G`; the copy is removed at the end.
No full gate was rerun; single test files only.

Verdict: merge after fixes.
The one Important finding is a two-line move in `serve.ts` plus a test; everything else may be parked as Minors.

## Important

### I-1 · A second signal during shutdown kills the runner at once and leaves a stubborn process group running

`ts/src/runner/serve.ts:97` removes both signal listeners at the start of `finish`, before `await runner.stopAll()` at `:98`, which for a group member that ignores SIGTERM lasts up to 10 s until SIGKILL.
With no listener left, a second SIGINT or SIGTERM takes Bun's default action and ends the runner on the spot.
Every session runs in a group of its own (`spawn.ts:211`, `detached: true`, killed as `kill(-pid, …)` at `:102`), so the group that was waiting for its SIGKILL keeps running, with its `LODGE_TOKEN` in its environment, and the runner is gone.
The builder's call 12 says the opposite ("A second signal during shutdown is ignored"); `signalled` does return early on `ending` (`:105`), but it is no longer registered by then.
The same holds on the final-close path (`finish(1, …)` from `:118`): a SIGTERM from a service manager during that `stopAll` ends the process the same way.

The likely case is exactly the one the design guards against: Ctrl-C, nothing happens for a few seconds because a group is waiting for its SIGKILL, Ctrl-C again.

Verified by running:
- In the scratch copy, a test appended to a copy of `serve.test.ts`'s harness (session with `grandchildIgnoresTerm`, `process.emit("SIGTERM")`, one `settle()`, then read the listener counts) found `[0, 0]` listeners for SIGINT and SIGTERM while `serving` was still pending.
- A standalone Bun 1.3.14 script with the same pattern (handler removes both listeners, then waits 2 s) exited 130 on a real second SIGINT and 143 on a real second SIGTERM, 0.3 s after the first.
- Not run: the whole chain with a real signal to a process running `serveRunner` with a stubborn grandchild; the survival follows from the two results above and `detached: true`.

Smallest fix: move the `process.off` loop from the top of `finish` to just before `resolve(code)` (after `timers.cancelAll()`), so the listener stays and its `ending` check swallows the second signal.
Test first: in `serve.test.ts`, with `grandchildIgnoresTerm`, emit SIGTERM, then emit SIGINT and SIGTERM again before advancing the timers; expect the listener counts to stay at one more than before until `serving` resolves, exactly one `stopping: ending every session` line, and the counts back to `before` afterwards.

## Minor

### M-1 · A test opens a socket against section 7, and the report does not list it as a call

`ts/tests/runner/websocket-link.test.ts:132-160` starts `Bun.serve` on 127.0.0.1 and connects to it.
Plan section 7 says "No test opens a socket", and section 6 says the header arriving through a real socket "is K2's alone".
The test carries a reason ("Only a socket shows what Bun itself puts on the upgrade") and is cheap (the file runs in 0.14 s), and what it checks (no `Sec-WebSocket-Extensions`, no `Cookie` or `Authorization`) is worth checking; but it is a deviation from a global constraint and is not among the builder's 14 calls.
Per `CLAUDE.md`, a finding that conflicts with the plan is recorded with `lodge add`.
Fix: either record the exception (scope `process`, the plan as `work_item`, cost if wrong: one loopback listener in the unit suite), or drop the test and leave the check to K2.
Also, `void server.stop(true)` at `:158` leaves the listener's end unawaited; the report explains why (`await` hung once the client had gone).

### M-2 · `stopAll` does not wait for a group whose main process ended on its own more than 1 s before

`ts/src/runner/daemon.ts:291-296` waits for the groups of sessions still in `sessions.all()`.
When a session's main process exits by itself, `spawn.ts:152-155` starts `end()` (SIGTERM to the group, poll, SIGKILL after 10 s), but `follow` removes the session from `sessions` after the 1 s drain (`daemon.ts:106-115`).
A shutdown between 1 s and 10 s after that exit does not see the session, so `stopAll` resolves without awaiting that group, and `timers.cancelAll()` (`serve.ts:100`) then cancels the poll that would have sent SIGKILL.
A leftover member that ignores SIGTERM (a background process the agent started) survives the runner.
From code reading only; not run.
Fix: keep each child's `ending` promise in a daemon-level set until it resolves (or keep the session in `sessions` until `agent.stop()` settles), and have `stopAll` await that set too.
Test: a fake whose main exits on its own with a stubborn grandchild; advance past the drain, emit SIGTERM, expect SIGKILL to `-pid` before `serving` resolves.

### M-3 · The in-process e2e's closing SIGTERM and "nothing alive" check prove nothing about serve's own stop

`ts/tests/e2e/runner-in-process.test.ts:101-113` stops the session through `session-stop` and waits for its process to die before it sends SIGTERM, so the final `pids.filter(alive)` holds whatever `finish` does.
Mutations run in the scratch copy against this file and `serve.test.ts`:
- `await runner.stopAll()` turned into `void runner.stopAll()`: e2e passes, unit suite 2 fail.
- serve never told of a close (the `closed(code, reason)` call in `connect` removed): e2e passes, unit suite 17 fail.
- a nonce on the wire other than the daemon's: e2e fails ("never online"), unit suite 18 fail.
So the e2e guards the handshake wiring through the real `runnerSocket` and hub (its stated purpose, and the plan's Done line), and the unit suite carries shutdown and reconnect; the builder's single mutation (dialling as `m-zzzzzz`) shows only that the test can fail, not that it catches a fault in serve.
That is enough for the plan's Done line, so this is Minor.
Fix: either send SIGTERM while the session is still live and keep the "nothing alive" check (then it tests serve's stop end to end), or drop the claim from the report.
The e2e also builds `SocketData` directly (`:69`), so `runnerUpgrade`'s header check is not in its path; `serve.test.ts:102` checks the nonce's form instead.
Its waits are turn-bounded, not timed: measured, "replied" took 7 to 9 turns (35 ms idle, about 50 ms with eight busy loops on the machine), against a cap of 2,000.

### M-4 · A signal during backoff with a live session is untested

Dispatch point 3.
By code reading the path is right: `finish` calls `waiting()` (`serve.ts:96`), which cancels the pending reconnect, then `stopAll` ends the sessions that kept running after the link dropped.
No test covers it: `an_unreachable_server_is_tried_again_after_one_second_doubling_to_sixty` (`serve.test.ts:114`) signals during backoff with no session, and the process tests signal with the link up.
Fix: one test: start a session, close the link from the far end, emit SIGTERM inside the 1 s wait, expect exit 0, the process gone, and `opened` unchanged after advancing 600 s.
Signal during connect was probed on the real binary instead: a loopback listener that accepts and never answers the upgrade, SIGTERM 1.5 s in, exit 0 after 10 ms, one `stopping: ending every session` line, no `link closed` line.

### M-5 · `CLOSE.stopping`'s comment names only the server

`ts/src/core/runner-close.ts:4` says "The server is stopping.", while `serve.ts:99` now sends 1001 as the runner (builder's call 7).
Fix: "The closing end is stopping.", which matches the table's own header ("for whichever end closes").

## Dispatch points

1. **The machine token.**
   It is in no URL, header, log line, error, or argument list.
   - `websocketLink` sends only `Lodge-Machine` and `Lodge-Nonce` (`websocket-link.ts:33-37`).
   - The errors carry `error.name` only (`serve.ts:130`).
   - The final sentences name the machine and the server, never the token (`serve.ts:16-26`).
   - The close reason is logged through `oneLine`.
   - The e2e checks all three logs for the token.

   Probed `runnerUrl` and `websocketLink`'s `checked` in the scratch copy:
   - Refused: `localhost.evil.example`, `127.0.0.1.evil.example`, `[::ffff:127.0.0.1]`, `127.1`, `0.0.0.0`, `LOCALHOST`, `localhost.`, userinfo (`user@`, `u:p@`, `127.0.0.1@evil.example`, `127.0.0.1\@evil.example`, `%2f@`, `#@`), a trailing slash, `//api`, `/x/../api`, `WS://`, and `:80` spelt out.
   - Accepted: `[::1]` and any `wss://` host.

   Redirects: against a loopback server answering 301, 302, 307, and 308 with a `Location` to a second loopback server, Bun's client closed with 1002 "Expected 101 status code" each time and the second server saw nothing.
   Proxies: with `http_proxy`, `HTTP_PROXY`, or `all_proxy` pointing at a loopback listener, a `ws://127.0.0.1` upgrade went direct and the proxy saw nothing.
2. **Close codes.**
   FINAL matches where the hub sends each code.
   - 4001 at hello for another version (`runner-socket.ts:107-110`).
   - 4003 at hello for a known machine with a wrong key (`:102-105`) and on the 30 s ping for a revoked machine (`runner-hub.ts:248-253`).
   - 4004 to the older link when a newer one attaches (`runner-hub.ts:271`).
   - 4005 the runner's own, after the server answers an unknown or revoked machine with `proof(secret, machine + nonce)` (`runner-socket.ts:157-160`), so retrying would loop.
   - Every other code the hub sends (1001, 1011, 1013, 4002, 4008, 4009, 4010) reconnects, and a lookup failure is 1011 (`runner-socket.ts:163-166`), not 4003, so a database hiccup does not stop the runner for good.

   No tight loop:
   - A synchronous throw from `dial` goes through `closed` into `retry.after`.
   - A close reported before `dial` returns is caught by `gone`.
   - The steady timer starts only in the welcome callback and is cancelled on every close (`serve.ts:113`).
   - The tests show 1, 2, 4, 8, 16, 32, 60, 60, 60 s, a 30 s welcomed link giving 16 s next, and a 60 s one giving 1 s.

   One coupling: the daemon's own `close(current, CLOSE.replaced, …)` (`daemon.ts:205`) would be reported as ours and read as final, but serve never holds two daemon connections at once, so it is unreachable here (see "Also seen").
3. **Stop.**
   SIGINT and SIGTERM end every live session's group, with SIGKILL for a stubborn member (the `stopAll` fix is right and its test failed first as reported).
   Signal during connect: probed, exits at once.
   Signal during backoff: right by reading, untested (M-4).
   Second signal: not ignored (I-1).
   A group of a session that ended on its own 1 to 10 s earlier: not awaited (M-2).
4. **`RunnerIo` in `io.ts`.**
   One copy: `command.ts` lost its interface and `index.ts` re-exports the type from `io.ts`.
   One `isFolder`, git's (`git/paths.ts:40`, identical body to the removed `config-file.ts` copy, its test in `tests/git/paths.test.ts:37-40`).
   One real-timers object in `main.ts:51`, also handed to `runnersFor`.
   `.dependency-cruiser.cjs`, `knip.json`, and `tests/structure/` are untouched by the diff, so no rule was loosened and nothing was raised.
   `REAL_TIMERS` in `tests/runner/fake-timers.ts` predates the slice.
5. **Tests.**
   The e2e: see M-3.
   - Real time: `serve.test.ts:236-243` polls `/proc` with `Bun.sleep(5)` for at most 2 s, with its reason stated, and the two process tests are the only real processes, each stated.
   - Sockets: `websocket-link.test.ts:132` opens one, with a reason but against section 7 (M-1).
   - Nothing else waits on real time.

## The builder's calls

1. `serveRunner(io, dial)` without a timers parameter: sound; nothing later in the plan consumes the three-parameter form.
2. `RunnerIo` in `io.ts` with `isFolder` and `timers`: sound.
3. Exits 0, 1, and 2: sound; the documentation-only systemd unit (F-7) should say `RestartPreventExitStatus=1 2`, or a final close becomes a restart loop at the service manager's pace (for the author, below).
4. FINAL holds 4005: sound, given `runner-socket.ts:157-160`; a loopback server whose store was replaced leaves the runner down until restarted, and its sentence says why.
5. STEADY 60 s: sound.
6. Close reason through `oneLine`: sound.
7. 1001 from the runner with the comment unchanged: M-5.
8. `stopAll` waits for every group: sound for live sessions; M-2 for groups already past their drain.
9. `owned(timers)`: sound; `cancelAll` leaves no timer behind, checked by the signal tests' `timers.count` of 0.
10. `crypto.getRandomValues` in serve: sound, but it repeats `main.ts:61`'s `random`; passing `random` through `RunnerIo` would make it one.
11. Log lines to standard error: sound.
12. A second signal is ignored: wrong, I-1.
13. `dial` for `open`: sound.
14. One real-timers home in `main.ts`: sound.

## For the author

- Whether 4005 should stop for good (call 4): it treats "unknown or revoked machine", "store replaced", and "another program on the port" alike, which is the safe reading, and costs a manual restart after a server restore.
- The restart rule in the documented systemd unit, given exit 1 for a final close and 2 for a config error.
- Whether a loopback socket test is allowed in the unit suite (M-1).

## Also seen

- `daemon.ts` is at 298 of 300 lines; the next change to it needs a split first, and M-2's fix will likely be that change.
- FINAL is keyed by code alone, so the daemon's own `close(current, CLOSE.replaced, "a newer link")` (`daemon.ts:205`) would read as "another runner replaced this one" and stop serving; unreachable with serve's one link at a time, but a future second link would hit it.
  Keying FINAL on "far end closed" as well (the link knows `ours`) would remove the coupling.
- `serve.test.ts` registers real `process` signal listeners; a test that fails before its closing `process.emit` leaves its serve listening, and the next test's `process.emit("SIGTERM")` also ends that one (Bun runs the files in one process).
  An `afterEach` that emits SIGTERM until `process.listenerCount` is back to its start would contain it.
- `serveRunner` sets `cloud: null` (`serve.ts:80`), so a real runner refuses cloud starts `agent-off` until wave 6 wires a `CloudAgent`; consistent with `start.ts:43`, worth a line in the merge notes so K5 is not tried before.
- The client socket sets no maximum payload (the builder's own note); the core parser bounds a frame only after Bun has buffered it.
- The plan's R slice listed `isFolder` among `config-file.ts`'s exports (plan line 722); the slice removes it in favour of git's, which is the better home, but the plan's Produces list is now stale.
- A `say` arriving during `stopAll` is still written to the session being stopped (`daemon.ts:173-198` does not check `stopping`); harmless, as the session is ending.
- The builder's note that Bun's client turns the server's 1001 into 1000 matters for nothing here, since both reconnect.
