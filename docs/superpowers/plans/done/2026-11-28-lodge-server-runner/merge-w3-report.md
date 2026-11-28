# Step 4, wave 3: merge of slices H1, H2, D, and X into `server-runner`

Model: Claude Opus 5.5 (integrator, merge judgement), no subagents.
Worktree `server-runner`, base a81692f.
Order: `server-runner-h1` 45b3296, `server-runner-h2` 93f6154, `server-runner-d` 60b30ee, `server-runner-x` 233998b.

## Progress

- Briefs, plan sections 5, 7, and 8, the four reports and reviews, and the wave 2 merge report read.
- Merge H1: e6ff150, no conflict.
- Merge H2: 5b5e5cd, no conflict.
- Merge D: 23f7501, no conflict.
- Merge X: 51ae3cf, two conflicts and two joins needed to compile and pass (below).
- Joins 1 to 9: bea25cd, 32d88c1 and 43b9e04, 5ae5077, de6f467, b9a07dd, ad2c7c0, b3763bb, 3fa68aa, c608c01.
- Gate on c608c01: exit 0, 0 differences, no `/tmp/lodge-*` left behind; pushed head c608c01.

## Conflicts and resolutions

- H1 (e6ff150), H2 (5b5e5cd), D (23f7501): merged without a conflict marker; after each, `tsc`, Biome, and the test files the merged side touched passed (H1: 13 files plus the 10 reading its changed helpers, 101 and 104 pass; H2: its files plus `tests/store` and `tests/api/serve.test.ts`, 468 pass; D: `tests/runner`, `tests/core`, and the five hub and socket files, 1322 pass).
- X (51ae3cf):
  - `ts/src/runner/index.ts`: union; the `spawn.ts` line exports `bunSpawner`, `Child`, `ERROR_TAIL` (X), `runnerSpawner` (D), and `Spawner`; D's `backoff`, `log.ts`, and `sessions.ts` lines and X's `agent-codex.ts` line kept.
  - `ts/tests/runner/memory-child.ts`: union; D's `linger` and X's `stderr` fields both kept.
  - The conflicted files came out of git with mode 0700 in the worktree; set back to 0644 before staging, so no mode change is committed.
  - X made `AgentSession.reason()` required; D's two hand-made sessions (`tests/runner/daemon-faults.test.ts` `failing`, `tests/runner/sessions.test.ts`) gained `reason: async () => null` (`tsc` refused the merge without it).
  - D's heap test `no_session_token_is_reachable_once_the_session_started` (`tests/runner/daemon-faults.test.ts`) failed on the merged tree ("Expected: false Received: true"): X's Claude Code `conversation` kept the token in its closure for `reason()`'s scrub (`agent-claude.ts`, `failureText(await child.errors(), token)`).
    Ruling: Claude Code's conversation keeps no token, and `failureText(raw, token: string | null)` hides token shapes alone when given null; why: every token lodge mints is token-shaped (`src/api/tokens.ts:21` `lodge_` plus base64url, `src/app/machines.ts:41` `lodgem_`), so `TOKEN_SHAPED` (`local-agent.ts`) already hides an honest server's token, and D's guarantee (plan section 5, "held in the runner's memory" only while needed; D's m-7) holds again; cost if wrong: a token of another shape, which only a compromised server would send and which it then already holds, could reach a reason text.
    Codex keeps the exact-token scrub, since `codexAgent` holds the token for the session's life anyway: each turn is a process and `childEnv` is reused (`agent-codex.ts:45`).
    Test first: `failure_text_without_the_token_still_hides_every_token_shape` (`tests/runner/agents.test.ts`) failed with `Received: "LODGE_TOKEN=[token], machine [token], parent [token]"` (a null split on the text "null") and with `TS2345` before the change; after it, `tests/runner` and `tests/core` 1308 pass, the heap test among them.

## Joins

### 1. Late frames (bea25cd)

- `ts/src/api/runner-hub.ts` `act`: `reply` and `exited` go to `HubEvents` for any session the authenticated machine names; dispatch decides by machine and session, live or ended (`src/app/dispatch.ts` `reply` and `exited`, through `placements.onMachine` and the `exits` set), as H1's list asks.
- The count of live sessions is now a per-link set (`Attached.live`): the sessions the welcome kept, plus each local `started` that settled a start, less each `exited`; `online()` reads its size.
  Without it an `exited` for an unknown session, now passed through, would have lowered the count.
- An `exited` forgets the last `say` only when that say went to the same machine, so a second machine cannot clear another's say record.
- `START_MS` (90 s, `runner-hub.ts:27`) already answered a start `lost` on H2's branch; tested by `start_answers_lost_after_90_seconds_without_an_answer` (`tests/api/runner-hub.test.ts:106`). Nothing added there.
- Ruling: a local `started` that settles no pending start, for a session the link does not hold, is answered with `stop`; why: after `lost`, `begin` ends the run and revokes its token (`src/app/dispatch-launch.ts`), so a late start would run on unplaced, and the same session missing from a later welcome is stopped by D anyway (`src/runner/daemon.ts:210`), so this does at once what a reconnect would do; cost if wrong: a runner that answers after 90 s sees a start it began stopped, and the person launches again.
  A cloud `started` is not stopped this way, since a cloud session does not run on the runner.
- Tests (in-memory link, `tests/api/hub-world.ts` over `linkPair`): `reply_and_exited_reach_dispatch_for_a_session_no_longer_live_which_decides_by_machine` (replaces `a_machine_speaks_only_for_sessions_placed_on_it`), and in the new `tests/api/runner-hub-late.test.ts` `live_counts_only_the_sessions_the_link_knows`, `an_exited_from_another_machine_keeps_the_last_say`, `a_started_after_its_start_was_answered_lost_is_stopped`, `a_second_started_for_a_live_session_stops_nothing`, `a_late_cloud_started_is_not_stopped_through_the_runner`.
  Seen failing first: the pass-through test ("Expected - 2, Received + 2"), the live count ("Expected: 0 Received: 1"), and the late start; the other three pass before and after and guard the change.
  After: `tests/api` and `tests/app/dispatch*` 527 pass; `tsc` and Biome clean; `runner-hub.ts` 298 lines.

### 2. Close codes (32d88c1)

- One table, `CLOSE` in `ts/src/core/runner-close.ts`, exported through `#core` beside the protocol; H2's `REASONS` (`ts/src/api/runner-close.ts`) take their codes from it, and D's three constants in `daemon.ts` are gone.
- Ruling: one code per meaning, whichever end closes; H2's numbers stay, and D's move to the code of the same meaning (its protocol faults to 4002, its quiet link to 4008, its older link to 4004), with the one meaning only the runner has, a wrong server proof, on the free 4005; why: H2's numbers are already in its socket and serve tests and in its report's table, and D's codes are read by nothing yet (W will read them); cost if wrong: W, reading a close, would act on 4003 as "register the machine again" if D's old numbers were kept, which is the confusion this removes.

| Code | Meaning | Sent by |
| --- | --- | --- |
| 1001 | The server is stopping | server |
| 1011 | The server failed (a lookup, or handling hello) | server |
| 1013 | Too many links have not said hello | server |
| 4001 | Server and runner versions differ | server |
| 4002 | Protocol: a frame out of order, a refused frame, a binary frame, too many junk frames | both |
| 4003 | Wrong key, unknown machine, or revoked machine, alike | server |
| 4004 | A newer link of the same machine replaced this one | both |
| 4005 | The server's proof is wrong (the runner sends no key) | runner |
| 4008 | No hello within 10 s, or no frame for 90 s | both |
| 4009 | The runner sent faster than the server reads | server |
| 4010 | The runner did not read | server |

- Tests: `each_close_meaning_has_its_own_code_used_by_both_ends` (`tests/core/runner-close.test.ts`), and D's eleven close assertions in `daemon.test.ts`, `daemon-faults.test.ts`, and `daemon-bounds.test.ts` now name `CLOSE.*`; `a_newer_link_closes_the_older_one` now checks the code (`replaced`), not only that it closed.
  Seen failing first: "Export named 'CLOSE' not found" in all four files; after: `tests/runner`, `tests/api`, and the core test 828 pass, `tsc`, Biome, knip clean.
- 43b9e04: `tests/core/front-door.test.ts` lists `runner-close.ts` among core's TypeScript-only files, which the join 2 commit missed (`front_door_exports_nothing_else` failed with `+ "CLOSE"`); this is how `server-url.ts` was added in 71ec537, one file name in the same list, so no rule is wider.

### 3. `linkPair` (5ae5077)

- One file, `ts/tests/core/link-pair.ts`: H2's shape (ends `a` and `b` that are `Link`s with `writable`, the pair's `closed` record, a close reported to both ends once) with D's per-end `join(events)` and its buffering of frames sent before an end joins.
  H2's `pair.join(a, b)` and D's `drop()` went, since `a.join`, `b.join`, and `writable = false` do each job once.
- `ts/tests/runner/link-pair.ts` removed; its user `tests/runner/daemon-world.ts` moved (`{ a: runnerEnd, b: serverEnd }`, `writable = false` for `drop` and `cut`), and `tests/api/hub-world.ts` and `tests/api/socket-world.ts` call `a.join` and `b.join`.
- No behaviour of a test changed, so no new test; after: `tests/runner`, `tests/api`, `tests/core`, and `tests/structure` 1783 and 1234 pass, `tsc`, Biome, knip clean.

### 4. Codex held at read-only by one gate (de6f467)

- `ts/src/runner/agent-codex.ts`: `codexRuns(mode)` answers `SANDBOXES.has(mode)`, the table `codexArgs` builds its arguments from; exported through `#runner`.
- `ts/src/runner/start.ts` `available`: `kind === "codex" && !codexRuns(agent.mode)` gives `mode-off`; D's `WITHHELD` table is gone, so `hello` offers Codex, and a start runs it, only in a mode `SANDBOXES` lists (today `read-only`).
- Test first: `the_daemon_offers_codex_in_exactly_the_modes_codex_args_passes` (`tests/runner/codex-args.test.ts`), every mode of `MODES.codex` plus two junk ones, `codexRuns` against whether `codexArgs` throws; failed with "Export named 'codexRuns' not found".
  D's own tests of the withheld mode (`daemon-refusals.test.ts` "Codex in workspace-write", `daemon.test.ts` `hello_leaves_out_codex_in_workspace_write_…`) pass unchanged; `tests/runner` 353 pass; depcruise (591 modules), knip, `tsc`, Biome clean.

### 5. A say over D's bound (b9a07dd)

- What each side did at the merge: D logged and dropped a say over its bound, sent no frame, and answered `relayed` again for a duplicate (`src/runner/daemon.ts` `say`, `src/runner/sessions.ts` `take`); H2 checks a `relayed` against the last say sent to that machine and passes it on (`src/api/runner-hub.ts` `act`); H1 moves the placement's `relayed` forward only (`src/app/dispatch.ts` `relayed`). Those three agree with each other; nothing on the server sends a `say` yet (T does), and `relayed` is the only thing that tells the person a message reached the session.
- The gap they leave: `relayed` is one position, a cursor (plan call 20), so it says every message up to it was delivered. With eight says waiting, a say at 9 was dropped; a reply then freed room and the say at 10 was delivered and answered `relayed` 10, so the dropped message 9 counted as relayed, and a resend from `relayed` would skip it (traced through `Sessions.take`, `sessions.ts:79-88` at the merge).
- Ruling: D delivers no say past one it refused until that one comes again, and answers a refused say with a new runner frame `declined { session, upTo }`, which the hub checks as it checks `relayed` and passes to `HubEvents.declined`, a no-op in dispatch that leaves `relayed` where it is; why: the first half makes `relayed` true (a position never passes an undelivered say), and the second lets T's relay chain learn that it must send again from `relayed` rather than wait for a reconnect, since without it a refused say stalls every later one until the next `welcome`; cost if wrong: one frame type more in slice P's protocol (`src/core/runner-messages.ts`, one union member and one parser row), and if T instead resends from `relayed` on every trigger, `declined` is read by nothing but costs nothing.
  This is my call, as the dispatch allowed.
- `refused` is not reused: H2 reads it only as the answer to a pending start (`settle`), and D's report gives the same reason.
- Tests first, each seen failing: `from_runner_round_trips "declined"` (`tests/core/runner-messages.test.ts`); `no_say_past_one_over_the_bound_is_delivered_until_that_one_comes_again` (`tests/runner/sessions.test.ts`); `a_say_over_the_bound_is_declined_and_none_past_it_is_delivered_until_it_comes_again` (`tests/runner/daemon-bounds.test.ts`, over the in-memory link); `a_declined_say_reaches_dispatch_under_the_checks_relayed_has` (`tests/api/runner-hub-late.test.ts`); `a_declined_say_leaves_the_relayed_position` ("w.dispatch.declined is not a function", `tests/app/dispatch-events.test.ts`).
  After: `tests/core`, `tests/runner`, `tests/api`, `tests/app` 2231 pass, `tests/structure` 275 pass; `tsc`, Biome, knip, depcruise clean; `runner-hub.ts` 299 lines, `daemon.ts` 293, `runner-messages.ts` 290.

### 6. The parser's `why` (ad2c7c0)

- Core's parser now refuses an unknown field with the fixed `why` "unknown field" (`src/core/runner-messages.ts:269`), pinned by `tests/core/runner-message-refusals.test.ts:23`; every other `why` is fixed text or a field of the frame's shape.
- H2's two users, `runner-hub.ts` (`end(at, frameRefused(parsed.why))`) and `runner-socket.ts:94`, still hold: the close reason reads "frame refused (unknown field); update the runner", as H2's tests expect (`a_frame_that_breaks_the_protocol_closes_with_a_named_reason`, the 500-character field case among them).
- `frameRefused`'s branch that cut a name off "…: unknown field" could no longer be taken, so it went; no test changed, and `tests/api` and `tests/core` 1434 pass.

### 7. `AgentSession.reason()` (b3763bb)

- At the merge nothing read `reason()`: X built it (`src/runner/local-agent.ts`, `failureText`: the last `ERROR_TAIL` = 2048 characters of standard error, `plain` and `oneLine`, every token-shaped value and, for Codex, the exact token as `[token]`), and D's end line and `exited` carried only the code.
- Ruling: the reason goes into the runner's own end line, `end r-… task k-… exit N, the agent's standard error: "<reason as a JSON string>"`, and into no frame; why: it is the agent's text, so it is quoted and named as the agent's standard error, never phrased as lodge's (`src/runner/log.ts` `endLine`), its length is bounded by `ERROR_TAIL` and `oneLine` (JSON quoting at most doubles it), and the X review calls an end reason in `exited` "a protocol change for later" (`x-review.md:34`), which I leave to the slice that shows it; cost if wrong: the person sees why a session failed only in the runner's log on that machine, not on the page, until `exited` carries it.
- D waits for the reason within the same one-second drain as the last replies (`daemon.ts` `follow`), so a standard error held open by a leftover process never holds `exited` back.
- Where O will find it: in the runner's log only (`lodge runner serve`'s output, one end line per session); the server never receives it. If O wants it on the page, the route is a `reason` field on `exited` in slice P's protocol, stored with the placement's end and shown as the agent's words.
- Tests first, each seen failing: `an_end_line_quotes_the_agents_reason_as_the_agents` (`tests/runner/log.test.ts`), `a_failed_session_ends_with_its_agents_reason_in_the_end_line_only` (a token in standard error comes out `[token]`, and `exited` carries only the code), and `a_reason_that_never_comes_holds_the_exit_back_no_longer_than_the_drain` (`tests/runner/daemon-sessions.test.ts`); after: `tests/runner` 358 pass, the heap test among them; `daemon.ts` 296 lines.
- Plan call 27 lists what a runner log line never holds: a frame's body, a brief, a message, a token. A standard error that echoed the brief would break it; neither fake agent does, and whether `claude` or `codex` ever does is a question for the real-binary checks (K3, K4), listed under Open.

### 8. Migrations (no commit needed)

- Only H2 added a migration: 12, `create table server_values(id text primary key, body blob not null, seq integer not null);` (`ts/src/store/schema.ts`, last entry of `MIGRATIONS`); `git diff --stat a81692f origin/server-runner-<slice> -- ts/src/store/schema.ts ts/tests/store/database.test.ts` is empty for H1, D, and X.
- H2 moved the pins itself: `user_version` 12 after a fresh open and after `checkMigration` (`ts/tests/store/database.test.ts:47`, `:207`), the "newer" case at 13 (`:53`), `server_values` in `checkMigration`'s empty-table list (`:220`), and `drop table server_values` in the migration 8 rewind (`:251`).
- Nothing renumbered; migrations stand at 1 to 12, and the next slice to add one appends 13.

### 9. "Must know" items for wave 3 (3fa68aa, c608c01)

Every item addressed to a wave 3 slice in H1's list (`h1-report.md:128-135`), the wave 2 merge report's list (`merge-w2-report.md:118-137`), and the slices' "Not done" and "Left" sections, with where it stands:
- H2 passes `exited` and `reply` through, and `start` answers within a bound: join 1; the bound is H2's `START_MS` = 90 s (`runner-hub.ts:27`), pinned by `a_started_after_its_start_was_answered_lost_is_stopped`.
- D sends a session's last `reply` before its `exited`: holds (`daemon.ts` `follow` awaits `pumped` before `send({type:"exited"})`), pinned by D's `a_reply_written_just_before_exit_arrives_before_exited_and_exited_arrives_once` (`tests/runner/daemon-sessions.test.ts:60`).
- D refuses Codex `workspace-write`: join 4 (one gate, X's `SANDBOXES`).
- Migration pins: join 8.
- H2's "the `@public` tags in `src/app/runner-hub.ts` may now be removable": removed (3fa68aa); knip clean without them.
- D's left item, `/srv/one` and `/srv/one/` read as two folders of one project, so `Sessions.busy` (a text comparison) let two sessions run in one checkout: `projectsOf` now resolves each folder and keeps one entry per folder (c608c01, `ts/src/runner/config.ts`); test first, `parse_config_reads_one_folder_written_two_ways_as_one_folder` (`tests/runner/config.test.ts`) failed with two extra entries; after, `tests/runner/config.test.ts` and `command.test.ts` 62 pass, `tests/runner` 359 pass.
  `lodge runner add` already wrote resolved folders (`folderOf`), so only a hand-edited `runner.json` was open to it.
- Left for later, each more than a few lines or not wave 3's: the two `isFolder` copies (`src/git/paths.ts:40`, `src/runner/config-file.ts:103`), which the wiring (O) settles by passing one into both; the hub's "note on the machine record" when a link is replaced, which H2's fix round made `Machine.linkReplaced`, so nothing is left there; D's cloud start refused `busy` when every folder runs a local session, which needs the author's ruling; D's m-8 second half (logging runner-raised errors at each throw site).

## For O (wave 4), T, and W (wave 5)

One list, each item with where it lives.

### O, the wiring and the page

- `session-end` calls `dispatch.sessionEnded(project, session)` after it ends the run; the tree's children are stopped and its held starts closed there (`h1-report.md:132`).
- Build runs with `launchRuns`, pass `lastEventOf` as `lastEvent`, frame the brief with `briefText`, and let the write path accept a reply written as a session whose run has ended (dispatch writes replies until `exited`, `src/app/runner-hub.ts` `HubEvents.reply`).
- `main.ts` and `serverCommand` build the hub with `runnerHub(() => dispatch, timers, log)` and the socket with `runnerSocket(deps)`; `ServerIo.listen` (`src/api/setup.ts`) does not yet take the socket handlers, so the running server does not open the runner socket yet (`h2-report.md:65`).
- Pass one `isFolder` into both `RunnerIo` and the daemon's `bunSpawner` deps, so `src/runner/config-file.ts:103` or `src/git/paths.ts:40` goes (the runner may not import `#git`).
- The page's launch form sends the `seen` that `lastEventOf` gave with what the person was shown; a launch is refused when any part the brief shows changed since.
- `Machine.linkReplaced` (read through `Accounts.machines()`, operation `machines`) holds when a runner link last replaced a live one; show it on the machine list.
- `OnlineMachine.live` now counts the local sessions the runner holds (the welcome's list, then each `started`, less each `exited`), not the placements; show it as such.
- Why an agent failed is in the runner's own log only: one end line per session, `…, the agent's standard error: "<quoted>"` (`src/runner/log.ts` `endLine`). To show it on the page, add a `reason` field to `exited` in `src/core/runner-messages.ts`, store it with the placement's end, and show it as the agent's words, never as lodge's.
- Close codes are one table, `CLOSE` in `#core` (`src/core/runner-close.ts`); anything that names a close uses it.

### T, the relay chain

- A refused say comes back as `declined { session, upTo }` through `HubEvents.declined`, a no-op today (`src/app/dispatch.ts`); the runner delivers nothing past `upTo` until that say comes again, so T resends from `relayed` on `declined`, or on its next trigger (a reply, a welcome) if it prefers one rule.
- `relayed` is a cursor: every say up to it was handed to the agent. For Claude Code that means written or queued to the child, not read (`d-report.md`, "Also seen"); delivery stays at least once (plan call 20).
- A Codex session in `read-only` may be unable to reach lodge at all (K4 items 6, 7, and 18, `x-report.md` "For the coordinator's real-binary check"); its replies then come back only through the relay, so T must not wait on a Codex session's own `lodge` calls or hooks.
- `HubEvents.relayed` and `declined` for a cloud session are checked against the machine the last `say` went to (`runner-hub.ts` `act`); T calls `hub.say` for every resend so that record is current.

### W, the WebSocket link and `lodge runner serve`

- Call `daemon(deps)` with `DaemonDeps.version`, `runnerSpawner`, and `backoff`; `connect(link, ready)` calls `ready` after the welcome, which is where W resets its back-off (D's m-2).
- Act on the close codes from `CLOSE`: `unknown` (4003) means register again, `versions` (4001) means stop and update, `replaced` (4004) means another link of this machine took over, `serverProof` (4005) means the server failed its proof, so do not retry blindly.
- `perMessageDeflate` is left to Bun's default on the server (off in 1.3.14, `h2-report.md:166`); W's client asks for none, and O may set `perMessageDeflate: false` in `serve.ts` so a changed default never opens compressed frames whose inflated size nothing bounds.
- `backoff.after` doubles on a cancelled reconnect and has no jitter (D's left item); harmless at one machine.
- The plan's call 22 counts a `send` answered -1 as a closed link; in Bun -1 means queued under back-pressure and 0 means dropped (`h2-report.md:48`, `bun-types/serve.d.ts:1-21`), and H2 follows Bun. W's `Link.send` answers false only for a frame that was dropped, whatever its socket library reports, since the daemon logs a reply it could not send as having no link and never sends it again (`daemon.ts:94-95`).

## Gate

On c608c01, under the heavy lock: `flock heavy.lock sh scripts/check.sh` from the worktree root, log kept outside the repository.
- Exit 0 on the first run; no load-sensitive test failed, so none needed a rerun alone.
- Python half: ruff format (841 files) and ruff check clean, mypy clean (195 source files), vulture clean, pytest 1399 passed in 49.77 s, `lodge check --gate` passed.
- TypeScript half: Biome clean (229 infos, no warnings or errors), `tsc` clean, depcruise no violations (591 modules, 2289 dependencies), knip clean, `bun test` 3436 pass, 0 fail, 16481 expect() calls, across 304 files.
- Differential: 625 records, 12 areas, 172 queries, 637 rewritten files, 0 differences.
- `/tmp/lodge-*`: 8817 before the gate, 8817 after; 8817 before and after the timing run below too, so the difference is 0 both times (the 8817 predate this merge).
- No proof process was started; nothing is left running.

## Times

- `bun test` in the gate: 32.82 s (Bun's own count, 304 files).
- The whole `check.sh`: 102 s wall (`date` before and after, inside the lock).
- Ten slowest files, from a second `bun test --reporter=junit` run under the lock (3436 tests, 0 failures, 32.86 s; Bun's JUnit output is not well-formed XML at one test name, so read by pattern, a file kept outside the repository):

| File | Seconds | Step |
| --- | --- | --- |
| `tests/api/challenge-limit.test.ts` | 2.44 | before 4 |
| `tests/e2e/hook-reports.test.ts` | 2.25 | before 4 |
| `tests/hook/entrypoint.test.ts` | 1.86 | before 4 |
| `tests/runner/spawn.test.ts` | 1.86 | 4, wave 2 (L) |
| `tests/runner/daemon-faults.test.ts` | 1.53 | 4, wave 3 (D) |
| `tests/structure/repository.test.ts` | 1.37 | before 4 |
| `tests/api/round-trip-script.test.ts` | 1.05 | before 4 |
| `tests/store/wal.test.ts` | 0.93 | before 4 |
| `tests/api/passkeys.test.ts` | 0.77 | before 4 |
| `tests/api/import.test.ts` | 0.72 | before 4 |

- `spawn.test.ts` spawns real fake children, none over 0.25 s (the slowest, `stop_after_exit_kills_what_is_left_of_the_group_after_ten_seconds`, 0.25 s); `daemon-faults.test.ts` is its heap snapshot (1510 ms in the full run, 40 ms alone per D's report), the reason D named; `repository.test.ts` is `repository_has_no_violations` alone (1.37 s).
- No wave 3 file other than `daemon-faults.test.ts` is over 0.7 s.

### The three slowest files older than step 4 (nothing changed there)

- `tests/api/challenge-limit.test.ts`: 1001 full passkey sign-ins, each a WebAuthn signature made in the test and checked by the server, to show that the 1001st challenge pushes out the first; a cheaper form makes the retention bound a parameter of the challenge store and runs the same test with a bound of, say, 10, keeping one test at 1000 only if the constant itself needs pinning.
- `tests/e2e/hook-reports.test.ts`: `hook_waits_two_seconds_for_an_answer_by_default` waits a real two seconds for the hook's default time-out, and every test builds a project and starts a session first; a cheaper form pins the default as a named constant and runs the wait on the injected `timeoutMs`, as `hook_gives_up_on_a_server_that_does_not_answer` already does with 20 ms.
- `tests/hook/entrypoint.test.ts`: eight `Bun.spawnSync` runs (`test.each` of two, three single tests, `test.each` of three), each a fresh Bun loading the whole CLI over an isolated git repository; a cheaper form checks the wiring in-process (not checked whether `main` allows it today) and keeps one spawn of the real entry point as the smoke test, at the cost of no longer proving each hook name end to end.

## Open

- Plan call 27 says a runner log line never holds a brief, a message, or a token; the end line now quotes the agent's standard error (join 7), scrubbed of token shapes. Whether `claude` or `codex` ever echoes the brief or a message on standard error is for the real-binary checks (K3, K4).
- After the late-start stop (join 1), replies the stopped session sends before its `exited` reach dispatch, which looks the placement up by machine and session and has no exit recorded for it yet; whether a start answered `lost` leaves a placement to write to is not traced. Worth a test in O's wiring that a `lost` start writes nothing.
- D counts a say over its bound as a junk frame toward the 100 in a row that close the link (`junk.ts`); a server resending into a full session could close its own link, then resend on the welcome. T's resend rule (on `declined` or on the next trigger) keeps this far off, but nothing bounds it on the server side yet.
- Codex's `exited` waits on `errors()` to read standard error to the end; a grandchild holding standard error open could hold `exited` back. The daemon's drain bounds the reason wait (join 7), not the exit itself; X's item.
- Replies made while no link is up are lost (D's call 11, accepted by its review); `relayed` positions survive by the resend, replies do not.
- Dispatch's exits set is in memory only (`h1-report.md:139`); after a server restart a late reply for a session that exited before it is written once more.
- D's cloud start refused `busy` when every folder runs a local session needs the author's ruling.
- Codex has no turn time-out; a turn that never ends blocks its session's queue until `stop`.

## Also seen

- The two JUnit runs differ in their expect() count (16481 in the gate, 16466 in the timing run) with the same 3436 tests; some tests make a varying number of assertions (a loop over a timer or a read that ends early). Not traced to a file.
- `/tmp` holds 8817 `lodge-*` folders that no part of this merge made; something earlier leaks them or they predate `CLEANUPS`.
- Biome reports 229 `useLiteralKeys` infos across the tree, all older than wave 3, so they do not fail `--error-on-warnings`; the gate's log is mostly those.
- A `read-only` Codex session reads the whole disk, `~/.codex/auth.json` included (X's "Also seen"); plan call 28 names only `runner.json`.
- `Queue.read()` assumes one reader, and `codexAgent.replies()` inherits that (L review).
