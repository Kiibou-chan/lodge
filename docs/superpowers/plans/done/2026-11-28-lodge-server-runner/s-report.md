# Step 4, slice S: start items in the waiting list

**`StartItem` differs from the plan's verbatim shape (coordinator's ruling 1, fix round): it has `readonly person: string`, the task's assignee when the item was written, and the list and the answers go by it, not by the live assignee.**
`wait` takes `StartRequest` (`Omit<StartItem, "id" | "kind" | "session" | "person" | "at">`) and refuses a task with no assignee (Conflict); `close` takes an optional fourth argument `by?: Actor`, written as the event's actor; `answerStart(starts, project, actor, id, how)` no longer takes tasks.
`startFields(kind, fields)` in `#app` is the one check of a start item's supplied fields, called by the SQLite store and the test fake.
H1 and O build on this shape.

Model: Claude Opus 5.5 (builder), no subagents.
Worktree `server-runner-s`, branch `server-runner-s`, base 86227aa.

## Status

Done: commits f26f13d and the fix round 1dafed5 on `server-runner-s`, pushed; gate green after each.

## What was built

- `ts/src/app/start-items.ts` (new): `StartWaitReason` (not on the app front door: knip found no reader outside `app/`, gate 2's only failure), `StartItem`, `StartItems` as the plan gives them, plus `StartClose` (the `how` union, named) and `answerStart`, the person's dismiss or confirm (person only, the task's assignee only, the right kind only, once).
- `ts/src/app/waiting-across.ts`: `WaitingKind.START` (`"start"`) and `WaitingKind.STARTED` (`"started"`), their union members (common fields plus `item`, `agent`, `starter`, `root`, and `reason` or `session`), `WaitingSource` exported, and the two `key` cases (the item's sequence padded to 16 digits, as held drafts are).
- `ts/src/app/waiting-starts.ts` (new): the collector `withStarts(source, starts, tasks)`, a waiting source that adds the open start items of tasks assigned to the person; task title and step through `oneLine`.
- `ts/src/store/start-item-events.ts` (new): the three kinds `run-start-waiting`, `run-start-flagged`, `run-start-closed` and `applyStartItemEvent` (projection `start_items`; a close of an item that is not open throws, so `rebuild` refuses an impossible history, as `settleHold` does).
- `ts/src/store/start-items.ts` (new): `SqliteStartItems`.
- `ts/src/store/schema.ts`: migration 10, table `start_items`; `ts/src/store/events.ts`: the three kinds in `WORK_ITEM_EVENTS`, `start_items` in `rebuild`'s list; `ts/src/store/index.ts` exports `SqliteStartItems`.
- `ts/src/api/start-items.ts` (new): person-only `start-dismiss {project, item}` and `start-confirm {project, item}`; `ts/src/api/person.ts` registers them and composes `withStarts` into `waiting-across`; `ts/src/api/options.ts` gains `startItems: StartItems`, wired in `ts/src/main.ts`, `ts/tests/api/world.ts`, and `ts/tests/e2e/server.ts`.
- Tests: `ts/tests/store/start-items.test.ts`, `ts/tests/app/start-items.test.ts` with the fake `ts/tests/app/start-fakes.ts`, `ts/tests/api/start-items.test.ts`; additions to `ts/tests/app/waiting-across.test.ts` and `ts/tests/app/front-door.test.ts` (extras); pins in `ts/tests/store/database.test.ts` moved to 10, with `start_items` dropped by the migration 8 rewind and checked empty by `checkMigration`.

## Tests, each seen failing first

- `tests/store/start-items.test.ts` (8 tests, 9 with the one below): `SyntaxError: Export named 'SqliteStartItems' not found in module .../src/store/index.ts`.
- `tests/app/start-items.test.ts` (8 tests): `SyntaxError: Export named 'withStarts' not found in module .../src/app/index.ts`.
  The cleaning test, rerun with `oneLine` taken out of `waiting-starts.ts`: `(fail) a_start_item_shows_the_agent_written_title_and_step_cleaned`.
- `tests/app/waiting-across.test.ts`, `waiting_across_breaks_ties_by_project_then_kind_then_key` extended with start items `"9"` and `"10"`; with the key unpadded: `(fail) waiting_across_breaks_ties_by_project_then_kind_then_key`.
- `tests/api/start-items.test.ts` (11 tests): each `TypeError: undefined is not an object (evaluating 'starts.wait')` before `ApiOptions.startItems` existed.
- `tests/store/database.test.ts` pins: moved with the migration (existing tests).
- `tests/store/start-items.test.ts`, `wait_and_flag_refuse_a_starter_root_or_session_that_is_not_an_id` (added after gate 1): `(fail) wait_and_flag_refuse_a_starter_root_or_session_that_is_not_an_id` before the check in `SqliteStartItems`.

## Calls made

- **The dispatch's "build on `work-held` and `work-declined`" read as: the three start-item kinds join the same `WORK_ITEM_EVENTS` map, as one spread entry like `RUN_EVENTS`, with an apply module of their own (`start-item-events.ts`) and a closing apply that throws on an item not open, as `settleHold` does; no second head-skipping path.**
  A held start is not stored as a `held` row: the plan's `start` and `started` items carry agent, starter, root, and session, which `HeldDraft` has no place for, and `approve` would have to launch, which is H1's.
  Cost if wrong: held starts move into the `held` table and `approve`/`decline`, which reshapes S's port and H1's `acceptStart`.
- **`StartItems` is a server-wide port in `ApiOptions.startItems`, wired in `main.ts`, `tests/api/world.ts`, and `tests/e2e/server.ts`, not a method of the per-project `Store`.**
  `Store` has a git implementation too, and start items live only in the server's store; `waiting-across` composes it in through `withStarts(source, starts, tasks)`.
  Cost if wrong: O moves one line of wiring.
- **The collector lives in `app/waiting-starts.ts`, not `waiting-across.ts`.** With it, `waiting-across.ts` was 312 lines; the union members, `WaitingKind` values, and `key` cases stay in `waiting-across.ts` (245 lines).
- **`app/start-items.ts` takes tasks through a structural `TasksOf` (`tasks(project)`), not `Pick<Tasks, "tasks">`.** Importing `tasks.ts` closed a cycle `lodge.ts → waiting-across.ts → start-items.ts → tasks.ts → lodge.ts` (gate 1's only failure).
- **Actor (coordinator's ruling 3, fix round): the server writes start items as `server`, as slice G and `accounts.ts` do; `close` takes an optional `by: Actor`, and `answerStart` passes the person, so her dismissal or confirmation is written under her name.**
  Cost if wrong: one constant, if the merge with G settles another spelling.
- **`byStarter` answers open items only.** Its readers (a session's end closing the starts it asked for, the count of a root's open asked starts) want open ones. Cost if wrong: one filter.
- **`close` answers false for an ID that is not an open item of that project, including a non-numeric ID, and writes no event.**
- **Answers: `start-dismiss` closes only a `start` item and `start-confirm` only a `started` one (409 otherwise); both need the signed-in person, membership (`settingsFor`), and that the person is the item's stored `person` (403), as `held`'s `authorised` checks the stored holder.**
- **The supplied fields are checked by one function, `startFields` in `#app` (coordinator's ruling 2, fix round): starter `person` (waiting items only) or an `r-` ID, task and root `k-` IDs, session an `r-` ID on a started item and null on a waiting one, agent a key of `MODES`, reason `no-runner` or `held` on a waiting item and null on a started one; anything else is a `LodgeError` and nothing is written.**
  The event body is built field by field, never the caller's object.
  Every supplied field is a closed value (an ID pattern of six characters or a fixed word), so it is refused rather than cleaned; that is stricter than `oneLine` and bounds every field. The only agent-written texts an item shows, the task's title and step, go through `oneLine`.
  Cost if wrong: if a free-text reason is ever wanted, it goes through `oneLine` with a length bound in `startFields`.
- **Waiting-item shape**: common fields plus `item` (the ID), `agent`, `starter`, `root`, and `reason` (`start`) or `session` (`started`); `by` is the starter, or the person's name for the person's own start; `question` is a lodge sentence, for example "r-… asks to start a claude-code session on k-…; it is held for you" and "r-… started codex session r-… on k-…; it runs, not yet confirmed by you"; `answers` names `start-dismiss` or `start-confirm` with `{project, item}`. The task title and step, the only agent-written texts on an item, go through `oneLine`.
- **`WaitingKind.START` is `"start"`, `STARTED` is `"started"`**, the plan's item kinds; the page prints the kind as written.
- **`ts/node_modules` was missing in the worktree**; `bun install --frozen-lockfile` from the lockfile filled it (nothing committed).

## Gate

`flock heavy.lock sh scripts/check-ts.sh`, gate 3 (kept outside the repository): exit 0.
Biome 0 errors (190 infos, as before), tsc clean, depcruise 0 violations (490 modules, 1907 dependencies), knip clean, bun test 2839 pass, 0 fail, 256 files.
Gate 1 failed on the depcruise cycle (fixed by `TasksOf`), gate 2 on knip's unused `StartWaitReason` export (dropped from the front door).
No load-sensitive test failed, so none needed a rerun alone.

## Not done

- Buttons for the two answers on the page, and the launch path that writes start items (`wait`, `flag`) and closes them on launch, stop, or end: O's and H1's.
- No code yet calls `SqliteStartItems.wait` or `flag` outside tests.

## Also seen

- The two answer operations answer `null` on success; the page has nothing to read back (not compared with the other person operations).
- knip prints a configuration hint `tests/fixtures/*.ts  Refine entry pattern (no matches)`; it does not fail the gate, and this slice touched neither `knip.json` nor `tests/fixtures/`.

## Fix round (review `s-review.md`, coordinator's rulings)

Model: Claude Opus 5.5, no subagents. Commit 1dafed5.

### Calls made (coordinator's, the author has not ruled)

- **Ruling 1: a start item keeps its person, the task's assignee read inside the writing transaction, stored in a new `person` column of `start_items` (migration 10 edited in place, as it is not merged); the list and `answerStart` go by it; a task with no assignee is refused (Conflict).**
  Cost if wrong: if the author instead takes reassignment away from agent tokens, the column stays harmless but the plan's `StartItem` gains a field H1 and O read.
- **Ruling 2: `startFields` checks every supplied field and the store writes an explicit body** (see Calls made above). Cost if wrong: a field H1 wants to store needs a line in `startFields`.
- **Ruling 3: actor `server`; the person's answers carry her as actor.** Cost if wrong: one constant.
- **Ruling 4: membership test added.** Cost if wrong: none.
- **Ruling 5, Minors:** M4 fixed by giving the fake the store's check (`startFields`) and the store's refusals (no task, no assignee), rather than a contract helper run on both, since the check is now one shared function and the fake can no longer accept what the store refuses; M5 fixed by dropping the api wrong-kind pair (the app test keeps the case). Cost if wrong for M4: a contract helper later, about forty lines.

### Findings and what was done

- I1 (reassignment hides the item): fixed as ruling 1.
- M1 (store unchecked agent, reason, and caller's object): fixed as ruling 2.
- M2 (actor `lodge`): fixed as ruling 3.
- M3 (membership untested): `start_dismiss_refuses_a_project_the_person_is_not_a_member_of`; with the `settingsFor` condition replaced by `if (false)` it fails (`(fail) start_dismiss_refuses_a_project_the_person_is_not_a_member_of`), restored after.
- M4 (fake not held to the store's contract): fixed as above, with `the_fake_refuses_what_the_store_refuses`.
- M5 (repeated cases): api `%s_refuses_the_other_kind_of_item` removed.

### Tests, each seen failing first

- `tests/store/start-items.test.ts`: `(fail) a_start_item_is_for_the_task's_assignee_when_written_and_stays_theirs`, `(fail) wait_and_flag_refuse_a_task_with_no_assignee`, `(fail) the_event_body_holds_the_start_item's_fields_only` (the body held `token`), `(fail) the_server_writes_start_items_and_a_person's_answer_is_written_under_her_name`, `(fail) wait_and_flag_refuse_a_starter_root_session_agent_or_reason_out_of_bounds` (extended with a task that is not an ID, an agent with a newline, an unknown agent, and a missing or unknown reason); the two shape tests failed on the missing `person`.
- `tests/app/start-items.test.ts`: `(fail) a_start_item_stays_with_its_person_when_the_task_is_reassigned`, `(fail) the_fake_refuses_what_the_store_refuses`.
- `tests/api/start-items.test.ts`: `(fail) a_start_item_stays_listed_and_answerable_after_an_agent_unassigns_its_task` (`Expected to contain: "9"`, `Received: [ "10" ]`), the reviewer's probe; the membership test as under M3.
- Fixture `k-sub000` renamed `k-sab000` and `k-nosuch` renamed `k-zzzzzz`, since `u` and `o` are outside the ID alphabet and the task is now checked as an ID.

### Gate

Gate 4 (kept outside the repository): exit 0. Biome 0 errors (190 infos), tsc clean, depcruise 0 violations (490 modules, 1908 dependencies), knip clean, bun test 2845 pass, 0 fail, 256 files, wall time 24.88 s.
Slowest of the slice's test files alone: `tests/api/start-items.test.ts` 530 ms, `tests/store/start-items.test.ts` 246 ms, `tests/app/waiting-across.test.ts` 229 ms.

### Also seen

- `StartWaitReason` stays off the `#app` front door (knip); H1's `LaunchAnswer` names it, so H1 puts it back when it reads it.
- The store still does not check that `root` is an existing task, only that it is a `k-` ID; H1 supplies it.
- For starter `person`, `by` shows the viewing person's name, which equals the item's `person` while one person signs in per server.
- H1's `acceptStart` should authorise on `item.person` as `answerStart` does, by the same comparison, not a second check.
- The page still does not draw the task's step (reviewer's Also seen); O's.
