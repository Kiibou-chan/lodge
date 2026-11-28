# Step 4, wave 3, slice H1 · Dispatch: build report

Model: Claude Opus 5.5 (builder, one agent, no subagents).
Worktree `server-runner-h1`, branch `server-runner-h1`, base a81692f.

## Progress

- Briefs read: wave 3 and wave 2 common briefs, the w2 merge report, the step 2 merge report, the w01 report, plan sections 2, 3, 5, 6, 7, and H1.
- Interfaces read in code: `startRules`, `Placements` (`counts` per chain), `StartItems` (`person`), `Runs` and `ProjectRuns`, `writeMessage`, `RunnerHub`, `HubEvents`, `Start`.
- Tests written first (6 files, 40 tests); every file failed before its code at import: `SyntaxError: Export named 'launchRuns' not found in module '.../ts/src/app/index.ts'` (the five app files) and `SyntaxError: Export named 'lastEventOf' not found in module '.../ts/src/store/index.ts'` (the store file).
- Code written; the 40 pass; biome, tsc, depcruise, and knip clean. Mutation checks: dropping the open-item count from the limit fails `open_start_items_count_toward_the_chains_ten_with_its_placements`; running launches outside the per-root chain fails three of the five queue tests.
- Gate run, committed 44e3908, pushed to `origin/server-runner-h1`.

## Status

Done. Head 44e3908 on `server-runner-h1`, pushed.

## What was built

- `ts/src/app/dispatch-model.ts`: `LaunchRequest`, `LaunchAnswer`, `Dispatch`, `DispatchDeps`, and the write port, as the plan gives them (without `clock`, see the calls).
- `ts/src/app/dispatch.ts`: `dispatcher`, with the per-root promise chain, `launch`, `acceptStart`, `stop`, and the `HubEvents` side (`welcome`, `placedOn`, `reply`, `relayed`, `exited`, `lost`).
- `ts/src/app/dispatch-launch.ts`: the request checks, `launchable` (exists, assigned, open, `seen` not below the last event), `overLimit` (placements plus open starts per chain), and `begin` (brief check, run and token, thread, placement, `hub.start`, and the end on any failure, refusal, or lost link).
- `ts/src/app/dispatch-runs.ts`: `launchRuns`, which gives `startRun`, `endRun`, and `runOf` over the `Runs` port.
- `ts/src/app/dispatch-tree.ts`: `endTree`, the one end of a session and everything below it.
- `ts/src/store/last-event.ts`: `lastEventOf(database)`.
- `ts/src/app/start-items.ts`: `openItemFor`, factored out of `answerStart`, so `acceptStart` and `answerStart` authorise on `item.person` the same way.
- Front doors: `#app` gains `Dispatch`, `dispatcher`, `LaunchAnswer`, `launchRuns`, and `StartWaitReason`; `#store` gains `lastEventOf`; `tests/app/front-door.test.ts` lists the five.
- Tests: `ts/tests/app/dispatch-world.ts` (fake hub and world), `dispatch.test.ts` (14), `dispatch-queue.test.ts` (5), `dispatch-accept.test.ts` (8), `dispatch-tree.test.ts` (4), `dispatch-events.test.ts` (7), `ts/tests/store/last-event.test.ts` (2).
- `ts/tests/app/start-world.ts` and `start-rules.test.ts`: the shared test IDs `k-root00`, `k-child0`, `k-other0`, `r-root00`, and `r-child0` contained letters outside the ID alphabet (o, i, l, u), so `startFields` refused them as soon as dispatch wrote a start item; they are now `k-r00t00`, `k-k1d000`, `k-0ther0`, `r-r00t00`, and `r-k1d000`.

### Tests and their failing-first lines

Every new test file failed at import before its code existed, so each test in it failed with that line:
- `dispatch.test.ts`, `dispatch-queue.test.ts`, `dispatch-accept.test.ts`, `dispatch-tree.test.ts`, `dispatch-events.test.ts`: `SyntaxError: Export named 'launchRuns' not found in module '.../ts/src/app/index.ts'.`
- `last-event.test.ts`: `SyntaxError: Export named 'lastEventOf' not found in module '.../ts/src/store/index.ts'.`

The tests, by file:
- `dispatch.test.ts`: a missing task is NotFound; an unassigned task is refused before any item or token, ahead of a stale `seen`; a stale `seen` is refused before the rules are asked, then a project token is refused by the rules; a person's launch without `seen`, with an unknown agent, or with a non-artefact subject is a LodgeError; no runner gives a `no-runner` item and a session's cloud start a `held` one; a held start mints no token, sends nothing, and writes no message; a local start carries the minted secret and a cloud start none (its token revoked at once), with the placement and the opening message checked; a `refused` and a `lost` answer each end the session and revoke its token; a write failing after the mint revokes the token in the same call; a session's same-kind start is started with an item and the person's makes none; the fifth live start is refused; open start items count toward the 10; no secret and no brief in answers, items, placements, or messages.
- `dispatch-queue.test.ts`: two launches together at 3 live give one started and one refused; an accept and a launch together likewise; two sessions' launches on two tasks under one root are serialised; launches under two roots do not wait for each other; a failed launch does not block the next in its chain.
- `dispatch-accept.test.ts`: an accepted start keeps the asking session's starter, root, and depth and asks the rules as that session; a stale `seen` is refused and the item stays open; only the item's person accepts it (Forbidden for another person and for a session, NotFound for no item); a started item is a Conflict; a task reassigned since is refused; no runner online is refused with the item kept and no token minted; an ended asking session closes the item; the person's own waiting start launches as hers.
- `dispatch-tree.test.ts`: stopping a session stops its children and grandchildren, named one first, cloud ones not sent `stop`; a session stops only sessions below it, a project token none; an ended or unknown session is refused; a stopped session's asked-for starts close `ended` and its own `started` item `stopped`.
- `dispatch-events.test.ts`: `welcome` ends local sessions missing from it (as lodge, actor `server`) and answers those it keeps; `placedOn` only for a live session on that machine; a reply is one thread message by the session's actor, blank replies and other machines' skipped; a reply over 256 KiB is replaced by a sentence naming its size; `relayed` moves forward only, cloud by `liveCloud`; `exited` ends a local session and closes its asked-for starts, cloud and other machines ignored; `lost` ends nothing.
- `last-event.test.ts`: a task's last event counts its own changes, its children's, and threads about them, and not another task's; an unknown task or another project's answers 0.

## Calls made

1. Dispatch records runs through the `Runs` port directly (`launchRuns`), never `ProjectRuns.start`, so `mayRecordSession` is not on any launch path; `startRules` is the only launch decision. Cost if wrong: the wiring slice must call `launchRuns`, not `ProjectRuns`, or a session's launches are refused by the session-token rule.
2. `runOf` answers role null for every run, since session tokens are minted with `role: null` and the run record holds no role. Cost if wrong: if a session token ever carries a role, an accepted start asks the rules with the wrong role; the fix is reading the role from the token in `runOf`.
3. `endRun` with no actor writes as `person("server")`, actor text `server`, for ends by `welcome` and `exited`. Cost if wrong: the run's `ended.by` reads `server`; another name is a one-line change.
4. The opening thread message is written before the placement, since `Placement.thread` is required (the plan lists placement first); its text is a fixed lodge sentence naming the session, never the brief. Cost if wrong: a failure between the two leaves a thread with no placement; the run is ended and its token revoked either way.
5. A cloud session's token is minted (the `Runs` port takes a credential in the same write) and revoked at once in `startRun`. Cost if wrong: one revoked token row per cloud session.
6. The limit check counts open `start` items whose starter is in the chain (top and its live descendants), not every item with the same root task, since two chains a person started on one task share a root task. The item being accepted is left out of the count. Refusal text: "10 sessions were already started or asked for in the chain started by r-...".
7. `acceptStart` refuses with the item kept open when no runner is online, a `seen` is stale, or the rules refuse; closes it `ended` when the asking session has ended; and closes it `launched` just before `startRun`, so a failure after that leaves it closed. A person's own waiting start is launched as the accepting person.
8. A task that is done is refused before the rules ("reopen it first"), and a brief empty or over 1 MiB is refused before any token is minted.
9. `DispatchDeps` drops the plan's `clock` (nothing reads it) and types `tasks` as `Pick<ProjectTasks, "show">`. `DispatchDeps`, `LaunchRequest`, and the run port types are not on the `#app` front door, since knip refuses unused exports; the wiring slice adds them when it uses them.
10. `stop` checks, in order: project token Forbidden, unknown session NotFound, a session stopping one not below it Forbidden, an ended session Conflict.
11. `relayed` for a session on another machine is taken from `liveCloud` when the session is a cloud one, so the say-machine need not match (plan: the hub records the say machine).
12. `lastEventOf` counts task events, children by `parent` in the stored task body, and `work_threads.seq` about either; artefacts are not counted, as the plan names only tasks, children, and threads.

## Gate

`flock heavy.lock sh scripts/check-ts.sh`: exit 0, wall 50 s. biome clean (214 infos, all pre-existing), tsc clean, depcruise no violations (547 modules, 2122 dependencies), knip clean, `bun test` 3169 pass, 0 fail, 11622 expect() calls, 280 files, 28.53 s.
Slowest files (junit, second run under the lock): `tests/api/challenge-limit.test.ts` 4.86 s, `tests/e2e/hook-reports.test.ts` 2.37 s, `tests/hook/entrypoint.test.ts` 2.00 s. The new files take 0.04 s at most.

## Not done

- No wiring: nothing constructs `dispatcher` or `launchRuns` with the real hub, store, minter, and `writeMessage`; that is the server wiring slice's.
- `reply` passes the runner's text through as given, bounded at 256 KiB; any further cleaning is left to the one message write path.
- If `endRun` itself throws in the failure path, the original error is thrown and the token stays live until the session is ended again.

## Also seen

- The shared test IDs in `tests/app/start-world.ts` were not valid IDs (fixed here, see above); `tests/core/tasks.test.ts` and `tests/store/tasks.test.ts` use `k-child0` too, which the task store accepts, so it does not check the ID alphabet of a task it creates.
- The worktree had no `ts/node_modules`; `bun install --frozen-lockfile` was run in `ts/`.

## Fix round

Head 45b3296 on `server-runner-h1`, pushed; model Opus 5.5 for every step.
Review: `h1-review.md`.

### Findings and what was done

- I-1 (coordinator's ruling 1): `Dispatch.sessionEnded(project, session)` added for O's `session-end`; it and `exited` end the tree through `endTree`, in the root's chain (`endIn`, `ts/src/app/dispatch.ts`).
  `exited` finds the session through the new `Placements.onMachine(machine, session)`, live or ended, so a run its hook ended still ends its tree.
  `endTree` is idempotent: an `endRun` refused as Conflict (already ended) counts as done, and a second end closes only what is still open.
  `reply` is written for a session placed on that machine, live or ended, until its `exited`; after it, it is dropped (an in-memory set of the last 4096 exits, lost on restart).
- I-2 (ruling 2): `ChainCounts.members` lists every session of the chain, ended ones included, and `overLimit` counts open `start` items whose starter is any of them (`ts/src/app/dispatch-launch.ts`).
- I-3 (ruling 3): `stop` runs its `endTree` in the root's chain, re-reading the named placement there; `begin` re-reads the starter's placement after `place` and before `hub.start`, and refuses and ends the run when the starter is no longer live ("session X, which asked for this start, has ended"), which covers an end through `session-end` too.
- I-4 (ruling 4): `BRIEF_PARTS` in `ts/src/app/brief.ts` (task, parent, children, artefacts, decisions, threads, sessions); `Brief` extends `Record<BriefPart, unknown>`, and `lastEventOf` is a `Record<BriefPart, clause>` (`ts/src/store/last-event.ts`), so a part added to the list fails to compile in both until both have it.
  The brief test asserts the brief's keys are `BRIEF_PARTS` plus `unread`; the last-event test runs one change per part from `BRIEF_PARTS` through a `Record<BriefPart, ...>`.
  Clauses: task events of the task, of its parent, and of its children; `artefacts.seq` of the task's artefacts; decision files whose text names the task; work threads about the task, its artefacts, and its sessions; run events of the task's sessions.
  Event bodies are read as JSON only for task and run kinds (`case when kind in ...`), since an upload body is binary.
  A thread about a child no longer moves the plan's last event, since the brief does not show it.
- M-1: fixed by the idempotent `endTree` (probe C as a test).
- M-2: `welcome` builds its answer from `liveOn` after the ends.
- M-3: not fixed; closing the opening thread needs a close on the write port, and the placement needs the thread before the start; left to the wiring slice, which owns `writeMessage`.
- M-4: `recordRun` in `ts/src/app/runs.ts` is the one recording step, used by `ProjectRuns.start` and `launchRuns.startRun`.
- M-5: a cloud revoke that fails ends the run and throws; an `endRun` failing in a failure path no longer replaces the first error (`endQuietly`); the `started` item is written before `placements.started`, and a failure of either stops the session on its runner and ends its run.
- M-6: a launch naming a subject whose start would wait is refused ("a start that waits keeps no subject; launch it on k-... instead"); checking that the subject is an artefact of the task before the mint needs an artefact port in `DispatchDeps`, not added, so that refusal still comes from the write path after the mint.
- M-7: a cloud brief over `CLOUD_ARGUMENT_LIMIT` minus 1 KiB (the runner's own line) is refused before the mint; the port is still an untyped string (wiring slice).
- M-8: `MemoryPlacements` reads liveness from `MemoryRuns.hasEnded`, as the store reads the run.
- Review point 11: `HubEvents` says the machine is the authenticated one and that the hub checked a cloud `relayed`'s machine.

### Calls made (coordinator's rulings)

1. A session's tree ends on whichever comes first, `session-end` or `exited`, through one idempotent function; a reply between the two is written, after `exited` dropped. Cost if wrong: a last reply after the exit is lost, or, the other way, an ended session's late text reaches her list.
2. The limit of 10 counts every open start item of the chain, whoever asked, ended askers included. Cost if wrong: a chain is refused starts that the narrower count would allow.
3. Stop and launch share the root's chain. Cost if wrong: a stop waits behind a launch in flight until the runner answers its `start` (bounded by H2's start timeout, which H1 does not set).
4. One list decides the brief's parts and the last-event check. Cost if wrong: launches are refused more often, as any change to an artefact, thread, decision, or session of the task asks her to read again.

### Failing-first lines

- `placement-contract` (fake and store): `error: expect(received).toEqual(expected)` for `counts_answer_the_live_and_the_total_placements_of_a_sessions_chain`; `TypeError: world.placements.onMachine is not a function` for `on_machine_answers_a_sessions_placement_on_that_machine_ended_or_live`.
- `dispatch-ends`: `error: expect(received).toEqual(expected)` for `a_session_whose_run_its_hook_ended_ends_its_tree_on_its_exit` (probe A); `TypeError: w.dispatch.sessionEnded is not a function` for `a_session_end_ends_the_tree_before_the_exit_...` and `a_reply_after_the_run_ended_and_before_the_exit_...`; `Conflict: session r-k1d001 has ended` for `a_stop_carries_on_past_a_member_whose_run_ended_while_the_tree_was_read` (probe C); `error: expect(received).toEqual(expected)` for `welcome_keeps_no_session_its_parents_tree_end_ended` (probe D).
  `a_reply_or_exit_from_another_machine_is_dropped` passed before and after; it guards the new lookup.
- `dispatch-races`: `error: expect(received).toBe(expected)` for `a_stop_of_the_starter_during_a_launch_leaves_no_child_live_and_no_child_token_live` (probe G); `error: expect(received).toEqual(expected)` for `a_launch_whose_starter_ended_outside_dispatch_before_its_start_is_refused_and_ended` and `open_starts_asked_by_an_ended_session_of_a_chain_still_count_toward_its_ten` (probe B: the second asker got seven `waiting`).
- `dispatch-failures`: `error: expect(received).toBe(expected)` for the revoke, flag, subject, and cloud-brief tests; `error: expect(received).toThrow(expected)` for `when_ending_a_failed_start_fails_too_the_first_error_is_thrown`.
- `last-event`: `error: expect(received).toBe(expected)` for the parent, artefacts, decisions, threads, and sessions parts and for the child-thread test; the task and children parts and the unknown-task test passed before, as the old query covered them.
- `brief.test`: `SyntaxError: Export named 'BRIEF_PARTS' not found in module .../src/app/index.ts`.

### Gate

`flock heavy.lock sh scripts/check-ts.sh`: exit 0; biome clean (214 infos, all pre-existing), tsc clean, depcruise no violations (550 modules, 2135 dependencies), knip clean, `bun test` 3193 pass, 0 fail, 283 files, 29.03 s.
A second `bun test` under the lock with junit: 27.24 s by bun, 56.7 s wall including the wait for the lock.
Slowest files: `tests/api/challenge-limit.test.ts` 3.52 s, `tests/e2e/hook-reports.test.ts` 2.34 s, `tests/hook/entrypoint.test.ts` 1.81 s.
The eight dispatch files and the last-event file take 0.12 s together.

### What H2, D, and O must know

- H2 must not drop `exited` or `reply` for a session that is not live; pass every frame from the authenticated machine to dispatch, which looks the placement up by machine and session, live or ended, and decides (today `ts/src/api/runner-hub.ts:133-134` on `server-runner-h2` drops them).
- H2's `start` must answer within a bound (a timeout giving `lost`), since a stop of a root now waits in the chain behind a launch in flight.
- O's `session-end` operation must call `dispatch.sessionEnded(project, session)` after it ends the run; the tree's children are stopped and its held starts closed there.
- The wiring must build runs with `launchRuns`, pass `lastEventOf` as `lastEvent`, pass a brief framed by `briefText` (the port is still a string), and let the write path accept a reply written as a session whose run has ended.
- D must keep sending a session's last `reply` before its `exited`, as its brief says: the server writes replies until `exited` and drops them after, whether or not the session's hook ended the run first.
- O (the page's forms): a person's launch is now refused when any part the brief shows changed since she read the task, so the page sends the `seen` that `lastEventOf` gave with what she was shown.

### Also seen

- The exits set in `dispatcher` is in memory; after a restart a late reply for a session that exited before it is written once more rather than dropped.
- A decision is counted when its text names the task, which also counts a decision that only mentions it; a decision removed from the brief by a later superseding one with another work item does not move the last event.
- `lastEventOf` scans the events, files, and threads of the project on every launch; fine at today's sizes, an index on `events(project, kind)` would bound it.
- The chain key is still project and root task, so two chains under one root task serialise their stops and launches together (the review's note); harmless.
