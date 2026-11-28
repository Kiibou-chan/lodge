# Slice A (Tasks): report

Model: Claude Opus 5.5 (claude-opus-5-5) for every step, one builder, no subagents.
Worktree `server-tasks-a`, branch `server-tasks-a`, pushed to `origin`.

Commits:
- a977ecc core
- ceba5ee app
- 357d849 store
- 2d45e3d api
- ddc6bfe modes
- 6624aee steering
- 01af980 cli (last)

## Specification and plan

No conflict between s-d1dd20, s-h4x7bx, s-pyr5rx, s-z0zk7y and plan section A.
One deviation from the plan's command list, `new|show|list|assign|step|done|reopen`: I added `built-from`, for steering point 5 (set after creation).

## What was built

- Core:
  - `ts/src/core/tasks.ts`: `Task`, `TaskChange` (created, assigned, step, built-from, done, reopened), `taskRefusal` (all validation), and `changedTask` (the fold).
  - `ts/src/core/work-items.ts`: `isWorkItemId(prefix, text)` for `k`, `a`, and `r`.
  - `ts/src/core/ids.ts`: `mintId` takes `"d" | "s" | "q" | "k" | "a" | "r"`.
- App:
  - `ts/src/app/tasks.ts`: the `Tasks` port, the `ProjectTasks` service (create, show, list, assign, step, builtFrom, done, reopen), and `taskError`.
  - `ts/src/app/ports.ts`: `Store.workItem(id)`.
- Store:
  - `ts/src/store/task-events.ts`: `applyTaskEvent` and `taskRow`.
  - `ts/src/store/tasks.ts`: `SqliteTasks`.
  - `schema.ts`: migration 4, table `tasks(project, id, created, body)`.
  - `events.ts`: `WORK_ITEM_EVENTS`, and `rebuild` deletes `tasks`.
  - `sqlite-store.ts`: `workItem`.
- API:
  - `ts/src/api/tasks.ts`: `TASK_FIELDS`, `isTaskOperation`, and `taskOperation`, called from one line in `operations.ts`.
  - `ApiOptions.tasks` is wired in `main.ts`, `tests/api/world.ts`, and `tests/e2e/server.ts`.
- CLI:
  - `ts/src/cli/verbs.ts`: `parseVerbs` and `VerbGroup`, both generic.
  - `ts/src/cli/grammar-tasks.ts`: `TASKS` (the verb declarations) and `TaskCommand`.
  - `ts/src/cli/tasks.ts`: `runTask` and the output.
  - `grammar.ts` checks `GROUPS` first.
  - `grammar-data.ts` holds `GROUPS = { task: TASKS }` and the help line.
  - `commands.ts` gains `case "task"`.
- Tests:
  - core: `tests/core/tasks.test.ts`, `task-marks.test.ts`, and `ids.test.ts`.
  - app: `tests/app/tasks.test.ts` and `task-fakes.ts`.
  - store: `tests/store/tasks.test.ts` and `task-seams.test.ts`.
  - api: `tests/api/tasks.test.ts`.
  - cli: `tests/cli/grammar-tasks.test.ts` and `task-output.test.ts`.
  - e2e: `tests/e2e/tasks.test.ts`, one test per command.

## Operations and commands, one example each

The wire is POST `/api/v1/<op>` with a body `{project, ...}`.

| Operation | Command | Output |
|---|---|---|
| `task-new {title, text, kind, parent, assignee, step, builtFrom}` | `lodge task new "Build the page" --kind plan --text t.md` | `created k-3m8qk2 · open · plan · nobody · Build the page` |
| `task-show {id}` | `lodge task show k-3m8qk2` | the head line, then `created by agent at T`; then the step, built-from, done, and reopened marks, each with who and when; then the text, and `tasks:` with the children |
| `task-list {}` | `lodge task list` | each plan with its tasks indented by two spaces; `no tasks` when there are none |
| `task-assign {id, assignee}` | `lodge task assign k-3m8qk2 author` (or `--nobody`) | the task's line |
| `task-step {id, step}` | `lodge task step k-3m8qk2 review` | the task's line, ending `· step: review` |
| `task-built-from {id, builtFrom}` | `lodge task built-from k-3m8qk2 a-000001` (or `--none`) | the task's line |
| `task-done {id}` | `lodge task done k-3m8qk2` | the task's line, in state `done` |
| `task-reopen {id, reason, where, when}` | `lodge task reopen k-3m8qk2 why.md --where review --when "2026-10-29 10:00"` | a person only; an agent token gets `lodge: only a person sends a task back; an agent token cannot reopen a task` (exit 2) |

A conflict exits 1; usage and not-found exit 2.

## How each steering point landed

First message:
1. Task events do not bump `heads.rev`.
   - The seam is `WORK_ITEM_EVENTS = [applyTaskEvent]` in `store/events.ts`; a new kind adds one entry.
   - Test: `tests/store/task-seams.test.ts`, "a_task_event_between_a_read_and_its_publish_does_not_reject_the_publish".
   - It was seen to fail with the seam emptied.
2. `mintId` takes `k`, `a`, and `r` in one edit of `core/ids.ts`.
   The shape check `isWorkItemId` sits in the new `core/work-items.ts`, so `ids.ts` gains only that one line.
3. Only a plan has children, and a plan has no parent.
   A done plan takes no new or reopened child (`core/tasks.ts`, `createdRefusal`).
4. Who and when are recorded and shown.
   - `Task` carries `stepSet`, `markedDone` (each `{by, at}`), and `reopened` (`{by, at, reason, where, when}`), all filled from the event's actor and stamp.
   - `task show` prints each one with who and when.
   - An agent reopen is a `Forbidden` (403) with the sentence above, raised in `ProjectTasks.reopen`.
5. The new `built-from` change, operation, and command set or clear the artefact after creation.
   The `a-` shape is checked both on create and on set.
6. Every file of the slice is now 100644 (ddc6bfe).
   `git ls-files -s ts | awk '$1!="100644"'` is empty.

Second message:
1. The apply cases live in `store/task-events.ts`, which returns a boolean as `account-events.ts` does.
   They are called through the `WORK_ITEM_EVENTS` list, the same seam as point 1 of the first message.
2. `Store.workItem(id: string): Promise<{ id: string; title: string } | null>` is declared at `ts/src/app/ports.ts`.
   - `SqliteStore` answers from the `tasks` table for this project, and null otherwise (tested in `task-seams.test.ts`).
   - `MemoryStore` (`tests/app/fakes.ts`) answers null.
   - `Forwarding` (`tests/store/interleaving.ts`) forwards it.
3. The verb level is `parseVerbs(argv, name, group, extras)` in `ts/src/cli/verbs.ts`, over a `VerbGroup<C>` table entry (`summary`, `verbs`, `command`).
   - A new group adds a file like `grammar-tasks.ts`, one entry in `GROUPS` (`grammar-data.ts`), and `| XCommand` in the `Command` union.
   - `GROUPS` is typed `VerbGroup<TaskCommand>`; the second group widens it to a union.
4. `TOP_HELP`: the only change is this text, inserted after the `close` line in the two-column layout:
   `    task      tasks of the project: new, show, list, assign, step, built-from,\n              done, reopen\n`
   - The invalid-choice list gains `, task` at the end (`grammar.ts`), pinned in the names string in `tests/cli/grammar.test.ts`.
   - `"task"` joined `COMMANDS` in `tests/e2e/help-lists-every-command.test.ts`.
5. `task-reopen` takes `reason`, `where`, and `when`, and the `reopened` event body stores all three.
   - `where` is required; core refuses a blank one with "sending a task back needs where, the place of the words".
   - `when` is optional and stored as null when absent; the event's own stamp is the fallback.
6. The migration count is not pinned beyond what migration 4 needs.
   `tests/store/database.test.ts` lines 47, 57, and 207 changed from 3 to 4, and nothing else.

## Decisions the plan did not settle (mine, with the cost if wrong)

- The event kind is `task-<change>`, and the body is the whole `TaskChange`.
  If this is wrong, the replay format changes, which needs a migration of the existing events.
- The projection is the `tasks` table, with the creation `seq` as the order and the folded task as a JSON body.
  If this is wrong, changing it is cheap, because `rebuild` derives it again.
- Validation is in core and runs inside the store transaction, so two writers cannot race past a check.
  The cost of changing this is moderate.
- The assignee must be a member of the project (the `members` table).
- The step defaults to "", the kind defaults to `task`, and task IDs are unique per project.
- A done task takes no step change.
  A plan is done only when every child is done, and a child reopens only while its plan is open.
- The agent-reopen refusal lives in app, not core, because core has no actor.
  A port caller that bypasses `ProjectTasks` is not refused; the only callers today are the API and tests.
- The CLI output format (a head line separated by ` · `) and the help texts of the new verbs are mine; they do not imitate Python argparse.
- `--nobody` clears the assignee and `--none` clears the artefact.
- `ApiOptions.tasks` is a port of its own; IDs come from `options.random(8)`.

## Not satisfied or open

- Review W2-5 asks for a port that A's create already calls, for C's `built_from` existence check.
  I did not add it, because it was not in the steering, so only the `a-` shape is checked today.
- `task reopen` from the CLI always meets the agent refusal, because the CLI carries only an agent token.
  Persons reopen through the API with the session cookie, tested in `tests/api/tasks.test.ts`.
  No page form exists for it yet.
- Test-first was kept in every layer, with one exception.
  `tests/cli/task-output.test.ts` was written after the e2e tests had driven `cli/tasks.ts`, so it passed on its first run.
  The API tests were confirmed to fail against the previous `api/tasks.ts`.

## Last gate (`sh scripts/check-ts.sh`, on the tree of 01af980)

- biome: no errors, and 53 infos, all pre-existing `useLiteralKeys`.
- tsc: clean.
- depcruise: "no dependency violations found (386 modules, 1468 dependencies cruised)".
- knip: clean.
- bun test: `2242 pass`, `1 fail`, `8267 expect() calls`, `Ran 2243 tests across 201 files`.
  The one failure is the known `tests/api/challenge-limit.test.ts` timeout (5000 ms).
