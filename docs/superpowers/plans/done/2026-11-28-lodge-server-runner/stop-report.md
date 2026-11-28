# Step 4: the server that does not exit after SIGTERM with a runner linked

Model: Claude Opus 5.5 (one agent, no subagents).
Worktree `server-runner-stop`, base `server-runner` at 5fe94ec.

## Reproduction

Script outside the repository (scratch), from source (`bun ts/src/main.ts`), the runner's `claude-code` set to `[bun, ts/tests/fixtures/fake-claude.ts]`, data under `/tmp/hand-lodge.*`, each run under `timeout` and `systemd-run --user --scope -p MemoryMax=2G`, its processes and folder removed at the end.
Route B of the merge report's hand check (a session row written into the scratch database, curl with the cookie).

| State at SIGTERM | Before the fix | After |
| --- | --- | --- |
| runner linked, no session | server alive after 5 s, state R, a full core (66 user + 34 system ticks a second) | exit 0 in 0.1 s |
| linked, one live session (fake claude, idle) | not run before (the smaller state already reproduces) | exit 0 in 0.1 s |
| linked, live session, one page reply relayed | not run before | exit 0 in 0.1 s |

Smallest reproducing state: a runner link alone.
The hub and the app are not involved: with `sockets.opened` cut out (the link never reaches the runner socket or the hub), the server still hangs.
Smaller still, outside lodge: in Bun 1.3.14, once a server has closed a WebSocket itself (`ws.close`), a later `server.stop(true)` returns a promise that never settles, even with no socket open and a second after the close (scratch `min7.ts`: client-closed socket then stop: settles in 0.1 ms; server-closed socket then stop 1.2 s later: does not settle within 1 s).
And in Bun 1.3.14 a top-level `await` on a promise that never settles keeps the process alive at a full core (scratch `tla.ts`: `await new Promise(() => {})`, 200 ticks in 2 s, never exits).

## Cause

`ts/src/api/serve.ts:70-72` (at 5fe94ec): the stop closed every runner link (`closeLink(link, REASONS.stopping)`, a server-side `ws.close`), then awaited `server.stop(true)`.
That promise never settles, so `listen` never resolves, `serverCommand` never returns, and `ts/src/main.ts`'s top-level `await` stays pending, which Bun spins on.
The listener is closed (the forced stop closes it before it returns), so curl got no connection and the runner reconnected elsewhere.
The signal handlers were still installed (cleanup runs only after the promise), so a second SIGTERM called `server.stop(true)` again, which changed nothing.
Any server-side close in the server's life poisons the later stop the same way (a link ended as silent, replaced, flooding, unknown, or busy), so not closing before the stop would not have been enough.

Evidence outside lodge (scratch scripts, removed; the shape in one line each, Bun 1.3.14):
- `Bun.serve` with a WebSocket; a client connects; the server calls `ws.close(1001, "x")`; 1.2 s later, no socket open, `server.stop(true)` is called: its promise does not settle within 1 s. Same with the client closing instead: settles in 0.1 ms. No close at all: settles in 0.2 ms.
- `await new Promise(() => {})` as a module's top level: the process never exits and takes a full core.
- lodge's own `listen` with handlers that do nothing, a client that never reconnects, SIGTERM: 1008 ms of CPU in the next second, never exits; with the close loop cut out, `listen` resolves and the process exits in 0.8 s.

## Fix (commit 1b00339)

- `ts/src/api/serve.ts`: with socket handlers, the stop is: `sockets.stopping()`, then `server.stop(true)` (its promise only caught), then the signal handlers off and `listen` resolved.
  The forced stop closes the listener and every connection before it returns, so nothing waits on its promise.
  The graceful path without handlers is unchanged.
  serve.ts no longer keeps its own map of links: the runner socket is the one place that knows every link.
- `ts/src/api/runner-socket.ts`: `stopping()`, the one stop function of the runner side of the server: every connection, waiting for its hello or attached, is closed with `REASONS.stopping` (1001, "the server is stopping; reconnect"); a waiting one's 10-second hello timer is cancelled; an attached one is ended at the hub through its `closed`, which cancels its ping, silence, and quiet timers and answers every pending start `lost` (the hub's existing `end`).
  This no longer depends on Bun calling the close handler for each socket.
  Connections are held in a `Map` (was a `WeakMap`) so they can be walked; the close handler deletes them as before.
  A connection already closed by `stopping` does not hand the hub a second `closed`.
- `SocketHandlers` gains `stopping(): void`.
- `runner-hub.ts` is not touched (still 299 lines).
- Files of the sibling slices touched: none (`runner/serve.ts`, `runner/command.ts`, `main.ts`, `hook/report.ts`, `api/page.html`, `runner/agent-cloud.ts` all unchanged).

What else the server starts and whether stop leaves it: the hub's per-link timers and pending starts (cancelled through `stopping`), the runner socket's hello timers (cancelled), the relay and dispatch (no timers of their own; a chain in flight at the stop finishes its database writes and ends), and the exporters (see "Also seen": not cancelled).

## Tests, each seen failing first

- `tests/api/serve.test.ts` `with_socket_handlers_serving_ends_when_the_forced_stop_returns_though_its_promise_never_settles` (Bun.serve mocked; `stop` returns a promise that never settles): failing first `Expected: true / Received: false` (listen still pending after the signal).
- `tests/api/runner-socket-stop.test.ts` `stopping_closes_waiting_and_attached_links_as_the_server_stopping_and_leaves_no_timer` (fake hub, fake timers): failing first `TypeError: socket.stopping is not a function`; after the first implementation it failed again on a doubled `closed 1001` handed to the hub, fixed by the close handler skipping a connection already closed.
- `tests/api/runner-socket-stop.test.ts` `stopping_ends_the_hubs_links_so_their_pings_silences_and_pending_starts_are_cancelled` (the real hub under the runner socket, one fake timers for both): three timers before (ping, silence, the pending start), none after; the start answered `lost`; the machine off `online`. Failing first `TypeError: socket.stopping is not a function`.
- Changed: `serve.test.ts` `with_socket_handlers_the_first_signal_ends_every_runner_link_then_stops_at_once` (was `..._closes_open_runner_links_...`): the order is now `stopping`, then `stop(true)`; `setup.test.ts:110` lists `stopping` among the handlers.
- `tests/api/socket-world.ts`: `over(hub, timers)` builds the runner socket over a given hub; `world()` is `over(new FakeHub(), new FakeTimers())`.

No test opens a socket or waits on real time.

## Real-binary check (by hand, not a test: tests open no socket)

Compiled binary (`bun build --compile src/main.ts`) at 1b00339, scratch folder, the hand check's route B, fake claude as the runner's `claude-code`:

| State at SIGTERM to the server | server | runner, SIGTERM after |
| --- | --- | --- |
| link only | exit 0, 0.1 s | exit 0, 0.1 s |
| link, live session (fake claude idle) | exit 0, 0.1 s | exit 0, 0.1 s, `end ... exit signal` |
| link, live session, a page reply relayed and answered | exit 0, 0.1 s | exit 0, 0.1 s |
| same, runner stopped first | exit 0, 0.1 s (after the runner) | exit 0, 0.1 s |

0.1 s is the poll step of the script (`kill -0` every 100 ms), so each exit came within it.
The runner logged `link closed (1000): the server is stopping; reconnect` each time (Bun's client reports 1000 for the server's 1001; the reason text arrives).
No `lodge` or fake agent process was left after any run; the scratch folders are removed.

## Runner side

Not the same shape.
`ts/src/runner/serve.ts` `finish` (lines 92-104) awaits `runner.stopAll()`, closes the link from the client side, then `timers.cancelAll()` on its `owned` timers, then removes the signal listeners and resolves: the stop is one function and cancels everything scheduled through the runner's timers.
The client-side close does not trigger the Bun server bug (that needs the server to close), and nothing awaits a Bun promise that can stay pending.
The runner exited 0 within 0.1 s in every run above, both before and after the server.
One open point, already in the merge report's Open 6: `cloud-start.ts`'s starts are not awaited by `stopAll`.

## The say-during-shutdown test (the coordinator's item)

`tests/runner/serve-stop.test.ts` `a_say_during_shutdown_is_neither_written_nor_relayed_and_leaves_no_child`, old line 159: `expect([alive(pid), alive(grandchild)]).toEqual([false, false])`.
It races.
`Child.stop` resolves once the group "is empty or has had SIGKILL, and the main process has exited" (`ts/src/runner/spawn.ts:24-25`); serve returns after that.
The main process is awaited (`exited`, reaped), so `alive(pid)` is false for certain; the stubborn grandchild has only had SIGKILL, and its end and reaping by its new parent are the kernel's work afterwards, which under load can still be in progress when the test reads `/proc/<grandchild>/stat` straight after `await s.serving`.
The sibling test `a_group_member_ignoring_sigterm_has_had_sigkill_before_serve_returns` checks only the SIGKILL, not the grandchild's death.
Fix (commit bb55792): before the signal, the test asserts the grandchild's process group is the session's (`/proc/<grandchild>/stat` field 5 equals `pid`), so the group SIGKILL that `untilKilled` sees reaches it; then `ended` is `{ killed: true, early: false }` and `alive(pid)` is false.
No waiting added; the grandchild's death itself is not asserted, which is the part no bounded check can make certain without waiting on the kernel.
`trackChildren`'s `afterEach` SIGKILLs every spawned group as before.
Not reproduced under load here; the argument is the contract above.

## whyEnded

The intended answer for both cases is `whyEnded: null`, as served.
`whyEnded` is `endReasonLine(run.endReason)` (`ts/src/api/runner-operations.ts:41`), and an end reason is only the agent's own words or a runner code for a failure (`ts/src/core/runner-frames.ts:6-33`: `RUNNER_ENDS` holds cut-off, silent, no-thread, bad-thread, unreadable, turn-unstarted; "never free text under the runner").
A session stopped by `session-stop`, or ended by its runner's SIGTERM (`exit signal`), carries no reason, so null; the merge report's expectation of a `whyEnded` line after a stop was wrong, not the code.
The server plan (`2026-11-28-lodge-server-runner.md`) says nothing about `whyEnded` or a stop line; the end reason came with commit efba909.
Whether a person-stopped session should carry a line such as "stopped by ada": the data exists (`Run.ended.by`, `ts/src/app/run-model.ts:47`, set from the stopping actor through `endTree(..., "stopped")`, `ts/src/app/dispatch-tree.ts:15-18`), so a line is cheap, but it changes what `sessions` answers and what the page shows, so it is the author's call; not built.
A runner stopped under a session would still have no line unless the runner sends a code for it (a new `RUNNER_ENDS` entry such as "the runner stopped"), also a protocol change, not built.

## Calls made

1. The fix does not wait on Bun's stop promise at all with socket handlers, rather than racing it against a timer. Cost if wrong: if a future Bun settles it and something needed that ordering, `listen` resolves a moment before Bun's own bookkeeping; the listener and connections are already closed when `stop(true)` returns, so nothing observable depends on it.
2. The one stop function lives in the runner socket (`stopping`), not as a new hub method, so `runner-hub.ts` (299 lines) needs no split; the hub's existing `end` does the cancelling. Cost if wrong: a later reader looks for a hub `stop`; the socket is the only caller anyway.
3. serve.ts lost its link map; links not yet attached are known to the runner socket. Cost if wrong: a socket handler other than the runner socket would have to close its own links in its `stopping`.
4. The real-binary check is a hand check, not a test, since tests open no socket (common brief, Rules).
5. The exporters' retry loop is recorded, not fixed (below): it needs a cancellable sleep in the app's ports, outside this slice's files.

## Also seen

- `ts/src/app/exporters.ts:55-85`: a project's export loop sleeps on the real clock (`clock.sleep`, `ts/src/main.ts:50`, a plain `setTimeout`) and, while the write fails or the target moved, retries every 60 seconds with no end; nothing stops it when serving stops. With an export target that keeps failing, `lodge server serve` would not exit after SIGTERM (the loop holds the event loop and keeps exporting after the stop); with one that succeeds it holds the process for up to 60 seconds of `EXPORT_INTERVAL_SECONDS`. Not reproduced here (needs an export target). The fix is an `Exporters.stop()` called from the same stop path, with a sleep that can be cancelled (the `Timers` port rather than `Clock.sleep`); outside this slice's files.
- Every serve test mocks `Bun.serve`, so no test could have caught a stop promise that never settles; the real-binary check is the only guard. A scripted check like the one above, run before a merge of server code, would catch the next one.
- At 5fe94ec a second SIGTERM after a hung stop only repeated `server.stop(true)`; the hand check's note that the handlers were off (`serve.ts:84-88`) was not so, they stay on until the promise settles, but the effect is the same.
- Bun's WebSocket client reports close code 1000 where the server sent 1001 (the runner's log: `link closed (1000): the server is stopping; reconnect`); the reason text arrives intact. `FINAL` in `ts/src/runner/serve.ts` keys by close code alone (already in the merge report's Also seen), so a final code the server sends might reach the runner as 1000 too; not checked here.
- An unsettled top-level `await` makes Bun 1.3.14 spin a core forever instead of exiting (Node exits with code 13). Any other path in `ts/src/main.ts` that can await a promise that never settles would show the same hang.

## Gate

`flock heavy.lock sh scripts/check-ts.sh` at bb55792: exit 0, wall 47 s (lock wait included); biome, tsc, depcruise (626 modules, 2469 dependencies, no violations), knip, and `bun test` 3637 pass, 0 fail across 320 files in 36.95 s.
Three slowest files were not measured per file (one gate run only); the touched files alone: `runner-socket-stop.test.ts` 0.22 s, `serve.test.ts` 0.24 s, `serve-stop.test.ts` 0.36 s.
Head: bb55792 on `server-runner-stop`, pushed.
