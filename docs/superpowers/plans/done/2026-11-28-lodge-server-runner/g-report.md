# Step 4, slice G: placements, `mayStart`, and the fixed limits

Model: Claude Opus 5.5 (builder, one agent, no subagents), every step.
Worktree `server-runner-g`, branch `server-runner-g`, from `server-runner` 86227aa.
Commit: ce06dab, pushed.
Fix round: 834696c, pushed.

**Interface changes for H1 (fix round).**
`Placement`'s shape is unchanged; the chain needs no new field, since `parent` already links it.
`Placements.counts(project, session)` now takes the starting session, not a root task, and answers `{ top, live, total }` for that session's chain (`top` the depth-0 session).
`chainOf(placements, session)` in `#app` is the one chain walk, used by the store and the fake.
`StartsSettings.set(project, value, actor)` takes the actor, recorded as the event's actor.
Step 2's `mayStart` is now `mayRecordSession`.

## What was built

- `ts/src/app/placements.ts` (new): `Placement` and the `Placements` port, verbatim from the plan.
- `ts/src/app/start-rules.ts` (new): `MAX_LIVE_PER_ROOT` (4), `MAX_TOTAL_PER_ROOT` (10), `StartsSetting`, `StartsSettings`, `StartContext`, `StartVerdict`, `MayStart`, and `startRules(context, project): MayStart`, step 4's fixed rule.
- `ts/src/store/placement-events.ts` (new): event kinds `run-placed`, `run-placement-started`, `run-relayed`, `run-starts-setting`, and their apply functions (split from `placements.ts` so `events.ts` imports no class that imports `events.ts`, as `run-events.ts` and `runs.ts` are split).
- `ts/src/store/placements.ts` (new): `SqlitePlacements`; liveness read from step 2's `runs` (a placement is live while its run's `ended` is null; a placement with no run row is not live).
- `ts/src/store/starts-settings.ts` (new): `SqliteStartsSettings`, `"at-once"` until set.
- `ts/src/store/schema.ts`: migration 10, tables `placements` and `starts_settings`.
- `ts/src/store/events.ts`: the four kinds in `WORK_ITEM_EVENTS`, both tables in `rebuild`'s list.
- `ts/src/store/runs.ts`: `hasProject` exported, reused by both new stores rather than written a third time.
- Front doors: `ts/src/app/index.ts`, `ts/src/store/index.ts`; `OnlineMachine` lost its `@public` tag (G is its first reader).
- Tests: `ts/tests/app/start-rules.test.ts` (16), `ts/tests/app/placements.test.ts` (the contract against the in-memory fake, 6), `ts/tests/store/placements.test.ts` (the contract against SQLite plus 5), `ts/tests/app/placement-contract.ts` (one contract for fake and store), `ts/tests/app/placement-fakes.ts` (`MemoryPlacements`, `MemoryStartsSettings`, for H1's tests); pins in `ts/tests/store/database.test.ts` moved to 10 (newer schema 11), `checkMigration` checks the two new tables empty, the migration 8 test drops both when it rewinds; `ts/tests/app/front-door.test.ts` extras.

## `startRules` answers

- The person: any kind, `flag: false`, `hold: false`, depth 0, root the task, machine the first online runner of the task's assignee with the kind (null and mode `""` when none or unassigned).
- A session token: refused unless its placement is live and on the token's own task; refused unless `ownTask` (step 2's, with the creator from `Tasks.creator`); refused at depth 2; refused at 4 live or 10 total placements under its root; otherwise `flag: true`, depth +1, root and parent from its placement; machine its own placement's machine when that runner is online for the assignee with the kind, else the first other one, else null; `hold: false` only for its own kind on its own machine with both modes ranked and the target's not above its own, and the project's `starts` at `at-once`.
- A project token (agent without a session), including one naming a live session through step 2's report path: refused, "a project token starts no session".

## Tests, failing first

- `tests/app/start-rules.test.ts`, all 16 at once before `start-rules.ts` existed: `SyntaxError: Export named 'startRules' not found in module '.../src/app/index.ts'`.
- `tests/store/placements.test.ts`, all 11 before the store existed: `SyntaxError: Export named 'SqlitePlacements' not found in module '.../src/store/index.ts'`.
- `tests/store/database.test.ts` pins after migration 10: `(fail) schema_is_created_once`, `(fail) newer_schema_is_refused`, `(fail) schema_1_is_migrated_to_2` (Expected 9, Received 10), then moved.
- `tests/app/placements.test.ts` runs the contract against the fake, which is test code; it passed on first run, so it never failed against production code.
- Because the first two files failed as whole modules, each rule was also checked by mutation after the code passed, every mutation caught: mode comparison always at once (2 fail), depth check removed (1), live limit removed (1), total limit removed (1), `starts: held` ignored (1), own machine not preferred (1), store liveness always live (4).

## Calls made

- **Step 2's `mayStart` stays as it is; the launch decision is `startRules(context, project)` in `ts/src/app/start-rules.ts`.**
  Step 2's `mayStart(actor, task, agent): boolean` (`ts/src/app/session-rules.ts:16-18`) gates `lodge session start`, which records a session started by hand: yes for the person and a project token, no for a session token (`ts/tests/app/runs.test.ts:77-82`; `ProjectRuns.start`, `ts/src/app/runs.ts:46`).
  The plan's widened rule answers the opposite for both agents (a project token never, a session on its own task yes), so moving the body into `start-rules.ts` and leaving the name, as the plan's file list says, would change `session start` and its tests, which the dispatch forbids.
  The plan's own A2-3 separates the two acts (a launch against a recording), so the launch rule lives in `start-rules.ts` under the plan's type name `MayStart`, and the name `mayStart` keeps step 2's meaning; `session-rules.ts` and `runs.test.ts` are untouched.
  Cost if wrong: H1 and later readers call `startRules(...)(actor, task, agent)` rather than `mayStart`; if the author wants one name for both, step 2's recording check is renamed (one call site, one test).
- **`StartContext.tasks` is `Pick<Tasks, "creator">`, not `{ show(id) }`.**
  `ownTask` needs the task's creating session, which `TaskShown` does not carry (`Task` has no creator; `Tasks.creator` is step 2's port, `ts/src/app/tasks.ts:14`), and the task itself arrives as `mayStart`'s argument.
  Cost if wrong: H1 passes the `Tasks` port it already holds; a caller with only a `ProjectTasks` needs the port too.
- **Placement and starts-setting events are written with actor `"server"`**, as account events are (`ts/src/store/accounts.ts:28`), since the port carries no actor; starter, parent, root, and depth are in the `run-placed` body.
  Cost if wrong: H1 needs an actor parameter on the port to name the launching person or session in the event's actor column.
- **`place` refuses a session with no run (`NotFound`) and a session placed twice (`Conflict`); `started` and `relayedUpTo` refuse a session with no placement.** The plan's order (H1 records the run, then the placement) makes the first never fire in use.
- **`run-relayed` keeps the maximum** in the projection as well as in H1's check, so a replayed or late event never moves the position back.
- **`below` walks through ended placements and answers only live ones**, so a live grandchild under an ended child is still found and stopped.
- **`liveCloud` answers live `cloud` placements whether or not `started` has recorded their cloud ID yet**; T's resend needs the ID and skips those with none.
- **The person's choice of runner is the first online one with the kind**, in the hub's order; the plan names no preference for her starts.
- **A session whose placement task differs from its token's task is refused** as not a live session lodge started; the two are equal by construction, so this is a guard only.
- **The limits count placements only**; the open `start` items toward the 10 are H1's (`recheck2` m-d), since S's items are in the same wave.

## Gate

`flock heavy.lock sh scripts/check-ts.sh` at ce06dab (log kept outside the repository): exit 0; biome clean (190 infos, as before), tsc clean, depcruise 0 violations (491 modules), knip clean (the known fixtures hint), `bun test` 2844 pass, 0 fail across 256 files, the load-sensitive tests included.
No stray `.bun-build` files.

## Not done

- Nothing in G's list; the readers of `startRules` (H1, S, O) are later slices.

## Also seen

- `ts/src/app/session-rules.ts:16-18`: once H1 lands, two functions answer "may this actor start", for two different acts; a one-line comment on each naming the other act would keep a later reader from wiring the wrong one (H1's brief should name `startRules` explicitly).
- `ts/src/store/runs.ts`, `artefacts.ts:32`, `tasks.ts:33`, and `read-tree.ts:7` each read `heads` for a project's existence in their own words; G reuses `runs.ts`'s `hasProject`, the others could too (not changed: outside G's files).
- `ts/knip.json`: the `tests/fixtures/*.ts` entry still matches no file and prints a hint each run (as the merge report noted); L adds the first fixture.

## Fix round

Model: Claude Opus 5.5, every step.
Rulings below are the coordinator's, not the author's; each says what it costs if wrong.

### Findings and what was done

- **I-1, a non-assignee's start.**
  `startRules` answers `hold: true` for a person whose name is not `task.assignee`, so the start becomes an item in the assignee's list; an unassigned task is held too, with no machine.
  Coordinator's ruling. Cost if wrong: another member's start on her machine waits for her click; undoing it is one line in `start-rules.ts`.
  Tests: `another_member_launching_on_the_assignees_machine_is_held`, `the_persons_start_on_an_unassigned_task_has_no_machine_and_is_held` (`tests/app/start-limits.test.ts`).
- **I-2, the limits count a chain.**
  A chain is everything under one depth-0 placement, followed through `parent`; `counts(project, session)` walks up to the top and counts every placement below it, ended ones included in the total.
  A person's depth-0 start is a new chain and is never limited.
  Refusals now read "the chain started by r-… already has 4 live sessions; stop one first" and "10 sessions were already started in the chain started by r-…".
  `Placement` keeps its shape; the `root` column and field are now read by no limit.
  Coordinator's ruling. Cost if wrong: a task can see more than 10 sessions over time across chains; a per-task cap would be a second count beside this one.
  Tests: the contract's `counts_answer_the_live_and_the_total_placements_of_a_sessions_chain` (fake and SQLite), `the_fifth_live_start_in_one_chain_is_refused`, `the_eleventh_start_in_one_chain_is_refused_ended_ones_counted`, `older_chains_on_the_same_task_do_not_count_against_a_new_one`, `the_persons_start_is_outside_the_limits`.
- **M-1, the rename.** Step 2's `mayStart` is `mayRecordSession` in `session-rules.ts`, `runs.ts`, the front door, and their tests; no behaviour change; `grep mayStart` finds nothing. Coordinator's ruling; cost if wrong: one rename back.
- **M-2, the surviving mutation.** `a_child_of_its_task_the_session_did_not_create_is_refused` asks for a child whose creator is null and one created by another session; replacing the creator lookup with the session's own ID fails it (shown below).
- **M-3, cloud held by its own rule.** `atOnce` answers false for `cloud` before any rank. Test `a_cloud_session_starting_cloud_is_held`, with a cloud-kind own placement. Coordinator's ruling; cost if wrong: a cloud session can never start cloud without her click.
- **M-4, unknown `starts` values fail closed.** The store answers `at-once` only for no row or the value `at-once`, and `held` for anything else; the fake does the same; `startRules` holds on `setting !== "at-once"`. Tests: `a_stored_starts_value_other_than_at_once_answers_held` (store, inserting `sometimes` directly) and `an_unknown_starts_setting_holds` (rule). Coordinator's ruling; cost if wrong: a corrupt value holds starts until the person sets the value again.
- **M-5, the person and the limits, an unassigned task.** Covered by `the_persons_start_is_outside_the_limits` and the unassigned test above.
- **M-6, who changed `starts`.** `StartsSettings.set` takes the actor; the event's actor is `actorText(actor)` (`ada` in the store test). A change to the plan's verbatim port, made because the review asked for it and it is three lines; H1 passes the person.
- **Also seen, fixed:** `MemoryStartsSettings.values` is private.
- **Also seen, recorded, not fixed:**
  - The upsert in `placement-events.ts` still updates only `cloud` and `body`. No event changes `machine`, `root`, or `thread`, so no test can tell, and `counts` now reads the body through `chainOf`, not the `root` column.
  - The `IN (...)` list and the full reads in `liveOn` and `liveCloud`: a query change worth making with an `ended` column or a join, larger than a few lines, and no test here reaches the scale.
  - `place` does not check the run's task: H1 supplies both; the guard in `startRules` refuses a mismatched session.
  - `MemoryPlacements.ended` is keyed by session alone: harmless while run IDs are unique per server.
  - `counts` reads every placement of the project to walk one chain; fine at a few hundred, worth a `parent` index or a stored chain column if projects keep thousands.

### Failing first

- Rename: `SyntaxError: Export named 'mayRecordSession' not found in module '.../src/app/index.ts'`, and `(fail) front_door_exports_nothing_else`.
- Rule tests before the change: `(fail)` for `the_fifth_live_start_in_one_chain_is_refused`, `the_eleventh_start_in_one_chain_is_refused_ended_ones_counted`, `older_chains_on_the_same_task_do_not_count_against_a_new_one`, `another_member_launching_on_the_assignees_machine_is_held`, `the_persons_start_on_an_unassigned_task_has_no_machine_and_is_held`, `an_unknown_starts_setting_holds`; 17 pass, 6 fail.
- Contract: `(fail) counts_answer_the_live_and_the_total_placements_of_a_sessions_chain` on the fake and on SQLite.
- Store: `(fail) each_placement_event_is_a_project_event_of_its_own_kind` (actor `server`, not `ada`) and `(fail) a_stored_starts_value_other_than_at_once_answers_held`.
- Cloud rule: the cloud test passed without the rule because `MODES.cloud` is empty, so with the rule removed and `MODES.cloud` set to `[""]` for the run: `(fail) a_cloud_session_starting_cloud_is_held`; both reverted.
- Creator lookup: the creator test passes against the current code; with `context.tasks.creator(...)` replaced by `actor.session.id`: `(fail) a_child_of_its_task_the_session_did_not_create_is_refused`; reverted.

### Structure

`tests/app/start-rules.test.ts` would have reached 356 lines, so it is split: `start-world.ts` (the fixture), `start-rules.test.ts` (189 lines, the rule), `start-limits.test.ts` (107 lines, limits and the fix-round cases).
`ChainCounts` is not exported (knip).

### Gate

`flock heavy.lock sh scripts/check-ts.sh`, once: exit 0, 39 s wall for the whole script; biome, tsc, depcruise, and knip clean; `bun test` 2852 pass, 0 fail, 257 files, 23.56 s.
Log kept outside the repository.
`bun test` prints no per-file times in the gate, and a second full run was not allowed, so the slowest files are of the ones this slice touched, each alone: `tests/app/front-door.test.ts` 697 ms (it compiles the front door's exports; not G's own), `tests/store/placements.test.ts` 220 ms, `tests/store/database.test.ts` 198 ms.
G's own rule files: `start-limits.test.ts` 98 ms, `start-rules.test.ts` 75 ms.

### Also seen (fix round)

- The `root` field and column of `Placement` are now read by nothing in G; H1 still writes them, and the depth-0 task stays useful for display, so they are kept.
- The plan's section 8 still names `mayStart` for the launch rule and `counts(project, root)`; it should say `startRules` and `counts(project, session)` before H1's brief.
