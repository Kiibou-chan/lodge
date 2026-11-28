# Step 4, wave 3, slice H2: the runner hub and its socket

For slice O: the read is `Accounts.machines()` (operation `machines`), whose `Machine.linkReplaced` holds the time a runner link last replaced a live one, absent until then.

Model: Claude Opus 5.5, every step (builder, one agent, no subagents).
Worktree `server-runner-h2`, branch `server-runner-h2`, base a81692f.
Head 93f6154 (fix round on 23b0dcf), pushed to `origin/server-runner-h2`.

## What was built

- `ts/src/api/runner-close.ts`: every close the runner link uses, with code and reason; `closeLink` cuts a reason to 123 bytes.
- `ts/src/api/runner-hub.ts`: `runnerHub(events, timers, log)` answers a `Hub`, the `RunnerHub` of `#app` plus `attach(machine, link, valid?)`.
  It does hello and welcome, start and its answers, say, stop, relayed, reply, exited, ping, the silence watchdog, and the bounds.
- `ts/src/api/runner-socket.ts`: `runnerUpgrade(request)` reads only the `Lodge-Machine` and `Lodge-Nonce` headers.
  `runnerSocket(deps)` runs the mutual proof (challenge, then hello with key check, then version) and hands the link to the hub.
- `ts/src/api/serve.ts`: `listen` takes optional `SocketHandlers`; the only module that opens a server socket, now held by a structure rule.
  With handlers, Bun gets `maxPayloadLength` 2 MiB, `backpressureLimit` 8 MiB, and `closeOnBackpressureLimit`; a binary frame closes with 4002.
- `ts/src/api/http.ts`: `GET /api/v1/runner` with an upgrade function upgrades; a missing or malformed header answers 401 with no body; a non-WebSocket request answers a usage error.
  Every other GET still answers "use POST", and a POST to the runner path follows the existing route rules (401).
- `ts/tests/structure/calls.ts`: rule "server socket outside api/serve.ts" for `Bun.serve`, `Bun.listen`, and `Bun.connect` in package api.
- Test helpers: `ts/tests/core/link-pair.ts` (the in-memory link), `ts/tests/api/hub-world.ts`, and `ts/tests/api/socket-world.ts`.

## Tests and their failing-first lines

- `tests/api/runner-hub.test.ts` (16) and `tests/api/runner-hub-frames.test.ts` (19): the first run failed with `SyntaxError: Export named 'runnerHub' not found in module .../src/api/index.ts`.
  The 90-second lost start, the flood bound, the relayed checks, and the drop log were added after and each failed on its own assertion first.
- `tests/api/runner-socket.test.ts` (15): the first run failed with `SyntaxError: Export named 'runnerUpgrade' not found in module .../src/api/index.ts` (0 pass, 2 fail).
- `tests/api/serve.test.ts`: "socket_handlers_reach_bun_serve_and_a_bun_socket_becomes_a_link" failed first (`websocket` undefined).
  "without_socket_handlers_bun_serve_gets_no_websocket_option" passed at once, as a pin of the unchanged path.
- `tests/api/handler.test.ts`: three of four new tests failed first with 400 "use POST" where an upgrade, a 401, or a usage error was expected; the fourth pins every other GET and passed at once.
- `tests/structure/calls.test.ts` "server_socket_outside_api_serve": all three calls failed first with an empty violation list.
- Mutations, each seen failing a test: removing the dummy `keyCheck` on the unknown path (the one-check-call test sees 0 calls), removing the version check, removing the machine check on a cloud `relayed`, removing the flood bound, removing the `placedOn` check for `reply`, and removing the redaction of an unknown field's name.

## Bounds

- Inbound frames at most 2 MiB, held twice: Bun's `maxPayloadLength` and the parser.
- Frames received and not yet handled: at most 64 frames and 8 MiB of text per link; past either, close 4009. A pong is not queued.
- Pending starts: at most 64 per machine (another answers `lost`); each answers `lost` after 90 s.
- Remembered `say` records: at most 4096 sessions across all machines, oldest evicted first.
- Outbound: Bun's buffer of 8 MiB (`backpressureLimit`) with `closeOnBackpressureLimit`; a send Bun drops (status 0) closes with 4010.
- A hello within 10 s of the upgrade (4008); 90 s without any frame closes (4008); the server pings every 30 s.

## Calls made, each with its cost if wrong

1. An unknown or revoked machine still gets a challenge, under a per-process secret drawn once, and its hello runs `keyCheck` against a fixed 64-zero value; tests count calls to the injected check. Wrong: timing or text would tell whether a machine exists.
2. Wrong key, unknown machine, and revoked machine get one close, 4003 "the machine or its key is not known; register the machine again". Wrong: machine IDs could be listed.
3. The key is checked before the version, so the version reply never reaches an unauthenticated caller. Wrong: the version leaks, a small cost.
4. Only Bun send status 0 counts as a closed link; status -1 means queued (`node_modules/bun-types/serve.d.ts:1-21`) and is bounded by `backpressureLimit` with close on the limit. This departs from plan call 22 and the H2 text, which count -1 as closed. Wrong: either healthy links drop at the first burst, or up to 8 MiB per link is held before the close.
5. `runnerSocket` takes a deps object (hub, accounts, random, timers, version, log, optional check), not the plan's `(hub, accounts, random)`. Wrong: O's wiring changes shape.
6. `attach` gains an optional `valid` callback asked at every ping, so a revoked machine is closed within 30 s (section 5). Wrong: a revoked machine keeps its link until it reconnects.
7. The `SocketHandlers` method is `opened`, not `open`, since the structure rule on file writing flags `x.open(a, {...})`. Wrong: only a name.
8. Any frame, not only a pong, resets the 90 s silence watchdog. Wrong: a busy runner would be dropped.
9. The hub answers hello with welcome; the socket forwards the hello text after the proofs. Wrong: welcome would live in two places.
10. `started` must answer a pending start on that machine: a local start needs a null cloud ID and the same mode, a cloud start a cloud ID and mode ""; otherwise dropped and logged by type. Wrong: a runner could invent a session.
11. A machine speaks only for sessions placed on it: `reply` and `exited` ask `placedOn`; `relayed` needs a `say` from this machine with `upTo` not above the last sent, and `placedOn` when local. The never-decreases check is left to H1. Wrong: one machine could mark another's text as read.
12. Close reasons never carry attacker text; an unknown field's name becomes "unknown field". Wrong: injected text in a reason.
13. `live` comes from the welcome answer, goes up on a local `started`, down on `exited`. Wrong: the shown count is off.
14. `linkPair` did not exist from slice P, so it is in `tests/core/link-pair.ts`; if D wrote one, the merge keeps one.
15. The HTTP tests went into `tests/api/handler.test.ts`, since `tests/api/http.test.ts` does not exist.
16. `Handler` is an overloaded type, so callers with one argument still get a `Response`.
17. `bun.upgrade(r, { data } as never)`: Bun's conditional option type on a generic `D` does not resolve; `Upgrade<D>` types the data one step earlier. Wrong: none at runtime.

## Not done

- O wires `main.ts` and `serverCommand`; `ServerIo.listen` in `src/api/setup.ts` does not yet take `SocketHandlers`, so the running server does not use the socket yet.
- The plan's "note on the machine record" when a second link replaces the first is not written; the older link closes with 4004 and nothing is logged.
- The `/** @public */` tags in `src/app/runner-hub.ts` may now be removable, since the hub reads those types.

## Also seen

- An unknown machine's challenge depends on the per-process secret, so it changes on restart; a known machine's changes on revocation. A prober repeating one nonce across a restart can tell them apart (the w01 review's m2). Residual for section 5.
- A fresh worktree needs `bun install --frozen-lockfile` before any test.

## Gate result

`flock heavy.lock ... sh scripts/check-ts.sh` exit 0, wall 40 s: biome clean (214 infos, no warnings), tsc clean, depcruise no violations (543 modules), knip clean, `bun test` 3188 pass, 0 fail, 277 files, 29.58 s.
The first gate run failed only on knip (`LinkEnd` exported unused); it is no longer exported.
Slowest files (junit run): `tests/api/challenge-limit.test.ts` 3.71 s, `tests/e2e/hook-reports.test.ts` 2.36 s, `tests/hook/entrypoint.test.ts` 1.87 s, none of them mine.
Mine: handler 0.03 s, runner-hub-frames 0.012 s, the rest under 0.01 s.

## Fix round

Model: Claude Opus 5.5.
Review: `h2-review.md` (Important 3, Minor 5); rulings from the coordinator.
Commit 93f6154.

### Each finding and what was done

- I1: a rejected event handler closes the link only for `hello` (1011).
  Any other failed frame is dropped and counted; the link stays up.
  The first failure is logged as `runner <m>: handling a <type> frame failed`, then failures are only counted for 60 s, and the count is logged at the end of that time or when the link ends (`runner <m>: <n> more frames failed`): at most two lines a minute per link.
  The protocol has no server-to-runner refusal for `reply`, `relayed`, or `exited`, so the drop is the whole answer; `started` and `refused` are settled without a handler and cannot fail this way.
  Tests: `tests/api/runner-hub-faults.test.ts`, the review's two cases (a reply in a closed thread, a reply of only U+200B), each showing the link open, another session's pending start answered `started`, and another session's reply delivered; and the bounded log.
- I2: with socket handlers, the first SIGINT or SIGTERM closes every open runner link with 1001 "the server is stopping; reconnect", then calls `stop(true)`.
  `serve.ts` keeps the open links in a map by Bun socket, removed on close.
  Without handlers the stop is unchanged (`stop()`, then `stop(true)` on a second signal).
  Test: `tests/api/serve.test.ts` "with_socket_handlers_the_first_signal_closes_open_runner_links_then_stops_at_once", against the spied `Bun.serve`; no socket opened.
- I3: `Hub.attach` answers `replaced: true` when it closes a live link of the same machine and logs `runner <m>: a second link replaced the first`.
  The socket then calls `Accounts.noteLinkReplaced(machine)`, which appends the server event `machine-link-replaced` (project "", actor `server`, body `{ machine, when }`), applied in `applyAccountEvent` as `linkReplaced: when` on the machine record.
  `machines()` and `machineKeys()` carry the mark; a rebuild restores it; an unknown or revoked machine answers false and writes nothing.
  No migration: the machine record is a JSON body.
- m1: the handshake secret is kept in the store: `Accounts.handshakeSecret(draw)` draws it once (event `handshake-secret-drawn`, table `server_values`, migration 12) and the socket reads it once per process, reading again after a failed read.
  A restart no longer changes the unknown-machine challenge; the flip on revocation stays, as the review judged.
- m2: `send` in the hub measures a frame's UTF-8 bytes (only when its length could exceed the limit) and sends nothing over 2 MiB, logging `runner <m>: a <type> frame over 2 MiB was not sent`; a start answers `refused` with `brief-too-long`, a `say` answers false and is not remembered.
- m3: at most 32 links open and not yet attached; one more is closed at once with 1013 "the server is busy; try again later", before any store read or timer.
- m4: "the_server_remembers_the_last_say_of_at_most_4096_sessions" (4097 says, the first one's `relayed` dropped, the second's and the last's heard).
- m5: the binary-frame close is `REASONS.binary` in `runner-close.ts`, beside the new `busy` and `stopping`.

### Failing-first lines

- `tests/store/machines.test.ts`: `TypeError: accounts.noteLinkReplaced is not a function` and `TypeError: accounts.handshakeSecret is not a function`.
- `tests/store/database.test.ts`: the schema tests failed on `user_version` 11 against the expected 12; after the migration, "migration_8_names_no_session_for_the_messages_written_before_it" failed with `SQLiteError: table server_values already exists` until its fixture dropped the new table too.
- `tests/api/runner-hub-faults.test.ts`: both reply cases `expect(received).toBeNull()` with the 1011 close received; the bounded log failed on the log lines; the oversize test failed with `frame: over 2 MiB` (the frame was sent and the test runner refused it); the replacement test `Expected: false Received: undefined`.
  The 4096 test passed at once, since the eviction existed; with the eviction removed it fails ("the_server_remembers_the_last_say_of_at_most_4096_sessions").
- `tests/api/runner-socket-limits.test.ts`: restart `Expected: "0707…" Received: null`; the note expected `[m-3m8qk2]` and got `[]`; the cap expected the 1013 close and got null.
  "a_failed_read_of_the_secret_closes_that_link_and_the_next_link_reads_it_again" was written after the reset it tests; with the reset removed it fails.
- `tests/api/serve.test.ts`: the stopping test failed on the order of closes and stops.
- `tests/api/machines.test.ts` "the_machine_list_shows_when_a_link_replaced_a_live_one" passed at once, a pin that the `machines` operation passes the mark through.

### Calls made in the fix round

1. Coordinator: only a failed `hello` closes the link; other failed frames are dropped, counted, and logged at a bounded rate. Cost if wrong: a frame whose failure means the store is down keeps being dropped while the link stays up, rather than reconnecting.
2. Coordinator: the first stop signal closes runner links with 1001 and stops with `stop(true)`. Cost if wrong: in-flight HTTP requests are cut at shutdown instead of finishing.
3. Coordinator: H2 writes the replaced-link note; event `machine-link-replaced`, mark `Machine.linkReplaced`. Cost if wrong: O reads another name, a rename.
4. Coordinator: the handshake secret lives in the store, migration 12, table `server_values` (id `handshake`). Cost if wrong: another slice's migration 12 collides at the merge; the merge renumbers one.
5. Coordinator, correction to plan call 22: Bun's `send` answers -1 when the frame is queued under back-pressure and 0 when it is dropped; only 0 means closed.
   The review's loopback proof sent 1 MiB frames to a client that did not read and got `[1048576, -1 ×9, 0 ×20]`, then Bun closed the socket (1006); `bun-types/serve.d.ts:1-21` documents the same.
   Counting -1 as closed would drop a healthy link at the second frame of any burst.
6. Mine: the replaced-link note is written by the socket from `attach`'s answer, not by the hub, so the hub stays free of the store. Cost if wrong: one call moves.
7. Mine: the bounded log counts per link with a 60 s quiet time on the injected timers. Cost if wrong: log volume differs, nothing else.
8. Mine: an oversize `start` is refused with `brief-too-long` whatever field made it large, since the brief is the only unbounded field. Cost if wrong: a misleading reason.
9. Mine: the 32-link cap counts links in the `looking` and `challenged` phases across all machines. Cost if wrong: a flood of handshakes delays a real runner's reconnect by its backoff.
10. Mine: the secret's first read happens alongside the machine lookup for every link, known or unknown, so both paths do the same reads.

### Close codes

| Code | Meaning | Reason text |
| --- | --- | --- |
| 1001 | The server is stopping | "the server is stopping; reconnect" |
| 1011 | The server failed (lookup, or handling `hello`) | "the server failed; reconnect" |
| 1013 | Too many links have not said hello | "the server is busy; try again later" |
| 4001 | Server and runner versions differ | "the server runs lodge <s>, the runner <r>; run one version on both" |
| 4002 | A protocol fault: a frame before the challenge or before hello, a second hello, a refused frame, or a binary frame | "wait for the challenge, then say hello; update the runner", "say hello first; update the runner", "hello was already said; reconnect instead", "frame refused (<field: problem>); update the runner", "send text frames; update the runner" |
| 4003 | Wrong key, unknown machine, or revoked machine, alike | "the machine or its key is not known; register the machine again" |
| 4004 | Another link of the same machine replaced this one | "another runner connected as this machine; stop one of them" |
| 4008 | No hello within 10 s, or no frame for 90 s | "no hello within 10 seconds; reconnect", "no frame for 90 seconds; reconnect" |
| 4009 | The runner sent faster than the server reads | "the runner sent faster than the server reads; reconnect" |
| 4010 | A send Bun dropped: the runner did not read | "the runner did not read; reconnect" |

Slice D uses 4002 to 4004 differently; the merge folds them.

### Gate result

`flock heavy.lock ... sh scripts/check-ts.sh`: exit 0, wall 37 s.
Biome clean (214 infos), tsc clean, depcruise no violations (545 modules), knip clean, `bun test` 3202 pass, 0 fail, 279 files, 28.63 s.
Slowest files: `tests/api/challenge-limit.test.ts` 4.24 s, `tests/e2e/hook-reports.test.ts` 2.38 s, `tests/hook/entrypoint.test.ts` 1.88 s, none of them mine.
Mine: `tests/api/runner-hub-faults.test.ts` 0.68 s (the 4097 says), `tests/api/machines.test.ts` 0.16 s, the rest under 0.03 s.

### Not done

- O wires `listen`'s socket handlers in `main.ts` and `serverCommand`, and shows `Machine.linkReplaced`.
- `linkPair` unchanged, as ruled; the merge keeps one file.

### Also seen

- `perMessageDeflate` is left to Bun's default (off in 1.3.14); setting it to false explicitly in `serve.ts` would guard against a default change. Not done, not ruled.
- `hello` is still parsed twice, once in the socket and once in the hub.
- `stop(true)` also cuts HTTP requests in flight at the first signal when sockets are given; with Bun's graceful stop waiting on WebSockets, there is no cheaper order.
