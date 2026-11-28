# Step 4 fix round, server side (branch `server-runner-fs`)

Model: Claude Opus 5.5 for every step, no subagents.
Base: `server-runner` at 085104b.
Status: done; head e20cfd2 on `server-runner-fs`, pushed.

## I-1: revoking a machine ends its sessions and closes its link

Files: `ts/src/api/machines.ts` (`revoked`), `ts/src/api/person.ts` (passes the actor), `ts/src/api/runner-hub.ts` (`Hub.revoke`), tests `ts/tests/api/machine-revoke.test.ts`, `ts/tests/api/runner-world.ts` (`closed()`).
`machine-revoke`, after `revokeMachine` answers true, closes the machine's link with `REASONS.unknown` (close code 4003, which the runner's `FINAL` table in `ts/src/runner/serve.ts` treats as final), which answers its pending starts `lost` at once, and then calls `dispatch.stop` as the person for every live local placement on the machine: dispatch's one end path, in the root's chain, ending the runs (token revoked with its cascade), stopping the sessions below, and closing their start items.
Tests, each seen failing first:
- `revoking_a_machine_ends_its_sessions_refuses_their_tokens_and_closes_its_link`: failed with `"status": 200` where 401 was expected for `session-show` with the session's token after the revoke.
- `revoking_a_machine_answers_its_pending_start_as_lost`: failed by timing out (5000 ms), the launch waiting for the 90 s start timer.
- `revoking_a_machine_leaves_a_cloud_session_it_started_live`: failed with `Expected: 4003, Received: undefined` (the link stayed open).

## I-2: a start's answer settles beside the frame queue

Files: `ts/src/api/runner-starts.ts` (new: pending starts, `askStart`, `settle`, `loseStarts`, cut out of the hub), `ts/src/api/runner-hub.ts` (299 to 262 lines), tests `ts/tests/api/runner-answers.test.ts`.
Fix chosen: the first of the reviewer's two forms.
Once the link is welcomed, `receive` settles `started` and `refused` at once instead of queueing them.
Before the welcome they are queued as before, so the server never sends a `stop` ahead of its `welcome` (the runner closes on any frame but `welcome` after its `hello`, `ts/src/runner/daemon.ts:231`).
Why ordering still holds: `settle` writes nothing to the store and touches only the link's pending starts and live set; a session's `reply` and `exited` frames still go through the queue in order, so its replies are written before its `exited`, `exited` is handled once in order, and dispatch's `exits` set drops anything after it; the runner sends `started` before any frame of that session, so settling it earlier never lets a frame of the session overtake it.
Why this and not the other form: no queued handler can now wait for a frame of its own link, so the cycle is gone on one link and across links; the other form (not awaiting `endIn` in `exited` and `welcome`) would leave the run's end running after the frame, so the existing tests that read an ended run after an `exited` would need more turns, and dispatch would need a log port.
Tests, seen failing first with the out-of-queue branch disabled (the fix was written before the tests in this item; I then disabled it and saw both fail):
- `an_exited_frame_does_not_hold_back_the_started_of_a_launch_in_its_chain` (the reviewer's probe, real dispatch): `Expected: true, Received: false` (the launch had not settled after 50 turns).
- `a_hello_waiting_on_a_start_another_link_answers_after_an_exited_is_welcomed` (hub, fake events): `Expected: true, Received: false`.

## M-1: the stop lets HTTP requests in flight finish, bounded

Files: `ts/src/api/serve.ts`, `ts/src/api/runner-socket.ts` (hands its timers to `listen`), tests `ts/tests/api/serve.test.ts`, `ts/tests/api/socket-world.ts`.
With socket handlers, the first signal closes every runner link, calls `server.stop()` without force and without awaiting its promise, checks `server.pendingRequests` every 100 ms on the injected timers, and forces `server.stop(true)` and resolves once none is left or after 5 seconds; a second signal forces at once.
`SocketHandlers` gained `timers`, so `listen`'s signature and its callers in `setup.ts` and `main.ts` are unchanged.
Tests: `with_socket_handlers_a_stop_forces_once_the_last_request_ends` and `with_socket_handlers_a_stop_forces_once_5_seconds_pass`, each failing first with `Expected: false, Received: true` (serving had ended at the signal); the two older socket stop tests now expect a graceful `stop()` before the forced one.
Proof on a real `Bun.serve` on 127.0.0.1 (a scratch script, bounded with `timeout` and `systemd-run`, removed): an open WebSocket the server closes itself, a 400 ms request in flight, SIGTERM at 100 ms; with the fix the request answers `200` and serving ends at 507 ms; with 085104b's `serve.ts` the request fails with "The socket connection was closed unexpectedly" and serving ends at 104 ms.

## M-2: no two live placements share a session ID

Files: `ts/src/store/placements.ts` (`place`), `ts/tests/app/placement-fakes.ts`, test in `ts/tests/app/placement-contract.ts` (runs on the fake and on SQLite).
Session IDs are not unique across projects: `runs` has `primary key(project, id)` (`ts/src/store/schema.ts:156-157`) and `recordRun` mints over the project's own runs only (`ts/src/app/runs.ts:41-42`).
Keying the hub's `says` and dispatch's fallback by project cannot be done on the server alone: every runner frame (`reply`, `exited`, `relayed`, `declined`) names its session by the `r-` ID alone, and the runner keys its own sessions the same way, so a frame cannot say which project it means.
So `place` now refuses, with a Conflict ("session r-... is live in another project; launch again"), a session ID that a live placement of another project holds; with that, a session ID names at most one live placement, and the hub's `says`, dispatch's cloud fallback in `relayed`, and the relay's `routed` each find the one placement the runner means.
The launch that meets it is ended as any failed place is (`begin` ends the run, which revokes its token) and answers 409; launching again mints a new ID.
Test: `place_refuses_a_session_id_a_live_placement_of_another_project_holds`, failing first on both the fake and SQLite with "Expected promise that rejects, Received promise that resolved".

## M-3: the handshake secret is kept in the event log (for the author)

Not changed, recorded.
The plan says the secret `s` that blinds the challenge for an unknown or revoked machine is "drawn once per server process" (plan line 131 and section 5).
The code draws it once for the server's data and keeps it in the event log: `ts/src/store/accounts.ts:278` appends `handshake-secret-drawn` with `s` in its body, and `tests/store/machines.test.ts` ("the_handshake_secret_is_drawn_once_and_kept_in_the_store") pins that on purpose.
What it costs: any copy of the database, a backup included, carries `s` for good, since events are never deleted; a reader of such a copy can tell which machine IDs exist, which the `machine-registered` events in the same file already tell, and nothing more.
What it may buy (my reading, not stated in the code): the challenge for one nonce stays the same across restarts.
For the author: confirm the deviation (and have the plan's call 5 say so), or rule that `s` is drawn per process and kept in memory only.

## The export retry loop and SIGTERM

Not changed, recorded.
`Exporters.run` (`ts/src/app/exporters.ts:56-86`) waits on `clock.sleep`, which in `ts/src/main.ts:49` is a bare `setTimeout`; with a failing target it retries every 60 seconds forever, and nothing stops it after `listen` returns, so `lodge server serve` would not exit on SIGTERM.
A cancellable wait on the `Timers` port is not small: `ExportPorts` takes a `Clock`, and the nine tests in `ts/tests/app/exporters.test.ts` drive the loop through a gated fake `Clock.sleep`, so moving the wait to `Timers` rewrites their time mechanics and four construction sites.
Smallest fix seen, for a later round: an `Exporters.stop()` that ends each loop at its next wake (each sleep raced against a stop promise), called by `main.ts`'s `listen` wrapper after `listen` returns, plus a sleep in `main.ts` whose timer is `unref`'d for the exporters only, so a pending wait no longer holds the process; an export left pending then runs at the next start, since `Exporters.start` exports every project with a target.

## Calls made

- I-1, the cloud placement on a revoked machine stays live. Reason: a cloud session holds no session token (`begin` asks for one only for `claude-code`, `ts/src/app/dispatch-launch.ts:102-104`), it runs off the machine, `welcome` and `exited` already leave cloud placements alone (`ts/src/app/dispatch.ts:197`, `:228`), and the relay sends its follow-ups through any online runner of hers (`ts/src/app/relay.ts:85-90`). Cost if wrong: a revoked machine's cloud starts go on taking follow-ups until she stops them on the page; the thief held only the brief and the cloud ID, no token.
- I-1, the link is closed before the sessions are stopped, so pending starts answer `lost` at once and the revoke never waits 90 s behind a launch in flight on that machine; the `stop` frames for its sessions are therefore not sent, and the runner ends its own sessions when it stops on the final close code. Cost if wrong: a runner that does not stop on 4003 (a thief's) keeps its processes, which hold only revoked tokens.
- I-1, the end path is `dispatch.stop` as the person, called from `machine-revoke` (`ts/src/api/machines.ts`); no new dispatch method. `dispatch.lost` stays a no-op. Cost if wrong: none seen; a session ended by an earlier tree in the loop is skipped by `stop`'s own live check.
- I-2, the first form (settle beside the queue), and only once welcomed. Residual: a queued `exited` or `hello` can still wait behind a launch in flight to another runner that does not answer, up to `START_MS` (90 s), and frames of its link wait with it; that is a bounded wait on another runner, not a cycle. Cost if wrong: a slow link behind an unanswering runner, up to 64 frames before the flood close.
- M-1, 100 ms checks of `server.pendingRequests` and a 5 s bound, timers handed to `listen` through `SocketHandlers.timers`. Cost if wrong: a request still running after 5 s is cut, as every request was before.
- M-2, uniqueness of live session IDs across projects at `place`, not keying by project (frames carry no project). The check reads placements by session without an index (the primary key is project, session). Cost if wrong: one table scan per launch; a launch that meets a live twin answers 409 and is launched again.

## Gate

`flock heavy.lock sh scripts/check-ts.sh`, second run: exit 0, wall 49 s; biome, tsc, depcruise (no violations, 644 modules), knip, and `bun test` 3716 pass, 0 fail, 330 files, 38.6 s.
The first run failed one test, `serve_passes_the_runner_socket_only_with_runners` (`ts/tests/api/setup.test.ts:110`), which pins the socket handlers' keys; it now lists `timers` too.
My test files alone: `machine-revoke.test.ts` 0.45 s, `runner-answers.test.ts` 0.36 s, `store/placements.test.ts` 0.27 s, `serve.test.ts` 0.21 s, `app/placements.test.ts` 0.09 s.
The three slowest files of the whole run were not measured: a second whole `bun test` with a timing report was refused as a second whole run.

## Not done

- The export retry loop (recorded above).
- M-3 needs the author's ruling (recorded above).
- I-2's form was written before its tests; the tests were seen failing with the fix disabled, not before it existed.

## Also seen

- `ts/src/api/machines.ts`: a revoke that finds no live machine (404) stops nothing, so a second revoke cannot be used to sweep sessions left over from a crash between the store write and the stops; a server restart's `welcome` never runs for a revoked machine either. Matters only if the process dies inside `machine-revoke`.
- `ts/src/app/relay.ts:13`: `personOf` answers for revoked machines too, which is what lets a revoked machine's cloud sessions route through her other runners; if the author rules the other way on the cloud call, this is the place.
- The runner protocol names sessions by `r-` ID alone; a runner holding two projects' sessions with one ID (now refused while both are live) would mix them in its own maps.
