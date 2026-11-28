# Step 4, slice O: operations, wiring, and the page's session forms

Model: Claude Opus 5.5 (builder, one agent, no subagents).
Worktree `server-runner-o`, base `server-runner` at c608c01.

## Progress

- Read: the wave 2 and wave 3 common briefs, the wave 3 merge report (its list for O), plan sections 3, 5, 7, and slice O, the H1 and H2 reports' notes for O.
- Code surveyed: `api/{options,setup,serve,http,person,operations,sessions,start-items,machines,auth,session}.ts`, `page.{html,js}`, `app/dispatch*.ts`, `app/start-rules.ts`, `store/last-event.ts`, `main.ts`, the test worlds.
- Built: `api/runners.ts` (`runnersFor`), `Runners` in `api/options.ts`, `api/runner-operations.ts` (person operations), `api/agent-launch.ts` (`session-launch`), one line each in `person.ts` and `operations.ts`, `session-end` calling `dispatch.sessionEnded` in `sessions.ts`.
- Tests so far: `tests/api/runner-operations.test.ts` (26), `tests/api/agent-launch.test.ts` (15), `tests/api/runner-wiring.test.ts` (2); helper `tests/api/runner-world.ts`; `tests/api/world.ts` builds runners (and leaves them out on request).
- Failing-first output kept outside the repository.
- Page built: Sessions section in `page.html` and `page.js`, tested in `tests/api/page-sessions.test.ts` (5).

## Result

Head `aa5c795` on `server-runner-o`, pushed.
Gate `flock heavy.lock sh scripts/check-ts.sh`: green, 3485 pass, 0 fail; `bun test` 33.53 s wall.
Slowest files (junit run): `tests/api/challenge-limit.test.ts` 2.62 s, `tests/e2e/hook-reports.test.ts` 2.25 s, `tests/runner/spawn.test.ts` 1.90 s; none is new, `page-sessions` is 0.55 s for five tests.

## Request-forgery protection

Every new page form goes through `sessionActor` in `api/session.ts`: a request whose `Origin` is not the server's own origin is refused with 403 "the request does not come from this server's page".
The cookie is SameSite=Strict, HttpOnly, and Secure, the body must be JSON (so a cross-site form needs a preflight), and the CSP sets `form-action 'none'`.
`runner-operations.test.ts` has one cross-origin test per new operation (`launch-read`, `session-stop`, `start-accept`, `starts-set`, `sessions`, `machines-online`, `session-launch`), each asserting no start was sent and no setting changed.

## Failing first

Seen failing before the code: `page-sessions` (5), `runner-operations` (26), `setup` (socket passed only with runners), `serve` (`perMessageDeflate`).
Not strictly first for `agent-launch` and `runner-wiring`: the code existed first, so the failing states were shown by disabling the wiring (outputs in a folder kept outside the repository) and by mutation: removing the live-placement check fails 2 agent-launch tests, removing `args.known` fails the extra-field tests, removing `settingsFor` fails the 5 membership tests, refusing ended runs in `write` fails both wiring tests.

## Calls made

- `Runners` carries `placements`, `timers`, and `read` beyond the plan's three fields, since the operations and the socket need them.
- New person operation `launch-read` answers `{seen, brief}`, so the launch form shows the brief and sends the `seen` it read.
- `sessions` answers `{starts, sessions}`: live sessions first, then at most 20 ended ones, so the page shows the current starts setting.
- The page test is `tests/api/page-sessions.test.ts` (the page is a fake DOM over `runInNewContext`), not an e2e file.
- `page.js` is now 402 lines; the size check covers `.ts` only.
- The real `Timers` live in `main.ts` beside the real clock, since core may not call `setTimeout`.
- Without runners every runner operation is a 404 "no runners on this server; start it with lodge server serve".
- `endReason` is read from an optional field on the run, cleaned through `oneLine`, cut at 500 code points, and printed as "The agent's own words on why it ended: ...".
- One `isFolder` is left to W: passing it in needs `src/runner` changes.
- `perMessageDeflate: false`: a compressed frame's inflated size is bounded by nothing lodge sets.

## Finding for the coordinator

A start the runner never answered ends its run after 90 s, but a reply the runner sends for it before `exited` is still written to the thread (`runner-wiring.test.ts`, second test).
This follows from "a reply is accepted until `exited`"; whether a lost start should accept it is a ruling, not a bug I fixed.

## For T and W

- T: `world(setUp, withRunners = true)` builds runners on FakeTimers; `tests/api/runner-world.ts` gives a connected fake runner (`connect`, `send`, `received`, `launch`, `answerWith`).
- W: `tests/runner/fake-timers.ts` keeps its own `REAL_TIMERS`; `main.ts` now has the server's own; the daemon's entry can share one if W gives them a home outside core.
- W: `isFolder` still has two definitions.

## For the coordinator's real-binary check

```sh
cd ts && bun run src/main.ts server serve   # then, from another shell:
curl -si -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' -H 'Sec-WebSocket-Extensions: permessage-deflate' https://<host>/api/v1/runner
```
Expect a 101 answer without `Sec-WebSocket-Extensions` in it (deflate off), or a refusal naming the missing machine token; and a `session-stop` on a live session closes its link only after the runner got `stop`.

## Also seen

- Biome reports 231 infos (literal keys) in existing files; none is an error.

## Fix round

Head `8e9b5ee` on `server-runner-o`, pushed.
Model: Claude Opus 5.5 for every step.
Failing-first outputs were kept outside the repository.

### Findings and what was done

- I-1, coordinator's ruling 1: `session-end` with a project token on a session that has a placement answers 403 "a project token stops no session", checked before the run is ended.
  `sessionEnded` now stops the named session as well as its tree, unless its runner already reported its exit.
  `dispatch.stop` on an ended session answers `[]` instead of 409, and the page then shows "Session r-… had already ended."
  Tests: `a_project_token_ends_no_session_lodge_launched` (no frame, both sessions live, no run ended), `a_project_token_still_ends_a_session_recorded_by_hand`, the hook test now expects the session's own `stop` and a plain `[]` from her Stop, and `page_stop_on_a_session_that_ended_itself_says_so`.
  Two app tests changed to the ruling: `dispatch-ends` expects the session's own stop; `dispatch-tree` expects `[]`, not `Conflict`.
- I-2, ruling 2: the started item's Stop sends only `session-stop` and reads the lists again (`page_stop_on_a_started_item_stops_the_session_and_leaves_no_item_and_no_error`).
- I-3, ruling 3: `sizeViolations` covers `.js` under `src` (planted `src/api/a.js` test).
  The page script is `page-passkeys.js` (69 lines), `page-sessions.js` (140), and `page.js` (228), joined by `page.ts` into the one `/page.js`, `page.js` last so it runs once every function is declared.
  The `innerHTML` ban reads the served script, so it covers all three; so do the fake-DOM tests.
  `biome.json` turns `noUnusedVariables` off for the two part files only, since their functions are called from `page.js`.
- I-4, ruling 4: `begin` hands a session that never started to `dispatch-unstarted.ts`, which ends its run (revoking its token, ending its placement) and closes its opening thread as `server` with lodge's own sentence: "session r-… never started: the runner refused it (busy)." (the code from the closed list), "…: the runner did not answer its start.", or "…: the session that asked for it had ended.".
  Tests: after a refused start and after a lost start, `waiting-across` and `threads` equal what they were before the start, and the start's token is refused with 401.
- Lost starts, ruling 5: a lost start is marked through `exitOf` and stopped on its runner with `hub.stop`; `reply` and `relayed` drop a marked session's frames.
  The second wiring test is flipped: the late `started` and reply are not written, the `stop` frame is sent.
- `endReason`, ruling 6: `sessions` reads the optional field as `{by: "agent", text}` (one line, 500 code points) or `{by: "runner", code}` (one line, 64 code points), anything else as null.
  The page prints "The agent's own words on why it ended: …" or "Ended by its runner: <code>" (the bare code, since K's table is not in this branch); `lodge session show` prints the same two lines in lower case.
- m-1: done as ruling 5.
- m-2: coded against K's union, still optional; K's writer makes it real.
- m-3: `session-launch` refuses any actor with `projectTokenOf(actor) !== null`; not failing first, since no project token carries a session before C2.
- m-4: the agent-token and cross-origin cases aim at a real waiting item and a live session and assert both untouched and no frame sent; with the Origin check removed all seven cross-origin tests fail.
- m-5: recorded, not fixed: it needs a new `Placements` read of a project's placements, in app, store, and the fakes, more than a few lines.
- m-6: the sentence is now "this server was started without runners; it launches no sessions".
- m-7: reading a start's brief again replaces the brief and its Launch; a change or input in Project, Task, or Agent hides Launch and clears the brief.
- m-8: a project whose sessions cannot be read gets its own line with the reason; the rest of the page reads on.
- m-9: `runnerStores(database, clock)` in `#store` gives the three stores; `main.ts`, the API world, and the e2e server use it.

### Calls made (the coordinator's rulings, with the cost if wrong)

- Ruling 1: a cloud session holding the project token can no longer end its own lodge-launched record through `session-end`; if wrong, cloud sessions need a session-bound way to end.
- Ruling 4: the refusal note is a fixed sentence naming the runner's code, with no new sentence table in core; if K's table is meant to cover refusals too, the note should read from it.
- Ruling 5: a reply a lost start sends before its exit is dropped; if wrong, the person loses that reply, but she was already told the session ended.
- Mine: `dispatch.stop` answers `[]` for an ended session rather than a sentence; the page words it.

### Dispatch lines touched (for the merge with K)

- `dispatch.ts`: `endIn` gains `stopNamed` (lines 40-46), the `exits` comment (46-47), the two `begin` calls pass `exitOf` (78, 130-143), `stop` answers `[]` (158), `sessionEnded` stops the named session unless exited (164), `relayed` checks `exits` (195).
- `dispatch-launch.ts`: one import (13), `begin`'s comment and signature gain `gaveUp` (89-95), the two end branches call `unstarted` (113, 117); the token minting lines and the `exited` path are untouched.
- `dispatch-model.ts`: two comments on `stop` and `sessionEnded` (33, 35), and `close` in `DispatchDeps` (58-59).
- New: `src/app/dispatch-unstarted.ts`.

### Gate

`flock heavy.lock sh scripts/check-ts.sh`: green, 3501 pass, 0 fail; `bun test` 34.61 s wall.
Slowest files: `tests/api/challenge-limit.test.ts` 2.34 s, `tests/e2e/hook-reports.test.ts` 2.25 s, `tests/hook/entrypoint.test.ts` 1.89 s; the new files run 0.05 to 0.26 s each.

### For T and W

- T: a thread lodge opened for a session that never started is closed by `server`; `DispatchDeps.close` is the new port, written through `lodgeFor(project, settings, person("server")).close`.
- W: `runnerStores` is the one place the runner stores are built; the daemon's entry should use `main.ts`'s `timers`.
- K: `endReason` is read as an optional union in `runner-operations.ts` and `cli/sessions.ts`; once `Run` carries it, drop the two casts.

### Left

- m-5, the per-run placement reads in `sessions`.
- The real-binary checks listed above, plus SIGTERM with a runner linked and the process gone within a second.

### Also seen

- `dispatch.stop`'s agent branch is still unreached, since `session-stop` is person-only.
- A person's `seen` above the task's last event is accepted.
- A session's launch with another task's artefact as subject records a run before the thread rules refuse it.
- `agent-launch.test.ts` builds a full launched world for each of the eight extra-field cases.
- `refresh()` fetches `projects` twice.
