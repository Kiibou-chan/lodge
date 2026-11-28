# Slice A (Tasks): review

Reviewer model: Claude Opus 5.5 (claude-opus-5-5).
Diff: `git diff c5632f3...server-tasks-a` (last commit 01af980), worktree `server-tasks-a`.
Paths are under `ts/` unless said otherwise.

## Findings

### I1 · Important · the head seam is a prefix match on `task-`, ahead of the record switch

`src/store/task-events.ts:5,23`: `TASK_EVENT = "task-"` and `if (!row.kind.startsWith(TASK_EVENT)) return false`; `src/store/events.ts:43,48` runs `WORK_ITEM_EVENTS` before the `switch`, so any later kind starting with `task-` (a workflow's, or a work-item thread kind someone names `task-thread-…`) is parsed as a `TaskChange` and never reaches its own case.
An unknown `task-*` kind also reaches `changedTask`, whose `switch` has no default, so it fails as a JSON or encoding error instead of `unknown event kind`.
Fix: exact kinds, `const TASK_EVENTS = new Set(["task-created", "task-assigned", "task-step", "task-built-from", "task-done", "task-reopened"])` (typed from `TaskChange["change"]` so a new change cannot be forgotten), `if (!TASK_EVENTS.has(row.kind)) return false`, and one store test that an event of kind `task-unknown` is refused by `rebuild` with `unknown event kind`.
The seam itself works: mutating `applyTaskEvent` to bump `heads.rev` fails `task_events_leave_the_tree_revision_alone` and `a_task_event_between_a_read_and_its_publish_does_not_reject_the_publish`.

### I2 · Important · the verb-level grammar is generic, its declaration helpers are task-only

`src/cli/verbs.ts` (`VerbGroup`, `parseVerbs`, `groupHelp`) is a table entry per group, as asked.
But `positional`, `option`, `flag`, and `verb` are private to `src/cli/grammar-tasks.ts:70-98`, and `verb` hard-codes the group at line 95 (`usage: lodge task ${usage}`) and the help layout at line 96.
B (`session`) and C (`artefact`) either copy all four, which is the second implementation W1-9 rules out, or edit A's file.
Fix: move the four into `verbs.ts`, `verb` taking the group name (`verb("task", usage, summary, actions, lines)`), and export them for `grammar-tasks.ts`; no output changes.

### I3 · Important · no port for the built-from existence check, so C must edit A's module

Plan, slice C: "checked against a real artefact through a port A's code already calls, so C does not edit A's module"; plan review W2-5; the builder's report, "Not satisfied or open", says it was not added.
Today `src/core/tasks.ts:78-82` checks only the `a-` shape and `src/store/tasks.ts:67-86` calls nothing else, so C (in parallel with B, which also touches task writes for `ownTask`) has to change `SqliteTasks.change` and the refusal.
Fix: `SqliteTasks` takes an injected `artefactExists(tx, project, id): Promise<boolean>` (default answering true), called in `change` when the change is `created` or `built-from` with a non-null `builtFrom`, a false answer becoming a `not-found` refusal `no artefact named a-…`; one store test with a lookup answering false.

### M1 · Minor · the agent-reopen refusal is in the app service, not behind the port

`src/app/tasks.ts:85-86` refuses an agent in `ProjectTasks.reopen`; the `Tasks` port (`src/store/tasks.ts:67`, `tests/app/task-fakes.ts`) records a `reopened` change from any actor.
The API reaches tasks only through `ProjectTasks` today, and the check is tested (removing it fails four tests, among them `only_a_person_sends_a_task_back` and `an_agent_token_cannot_send_a_task_back`), but slice B's session code, holding `options.tasks`, can bypass it.
Fix: give `taskRefusal` the actor kind (`byPerson: boolean`) and refuse a `reopened` change from a non-person there, so every port implementation inherits it; keep the 403 mapping in `taskError` (a new refusal kind `forbidden`).

### M2 · Minor · verb lookup reads the prototype

`src/cli/verbs.ts:29` (`group.verbs[first]`) and `src/cli/grammar.ts:97` (`GROUPS[name]`) index plain objects.
`lodge task constructor` throws `TypeError: undefined is not an object (evaluating 'decl.actions.filter')`, and `lodge constructor x` now throws in `parseVerbs` (`group.verbs[first]`).
The top-level lookup was already broken at c5632f3 (`lodge constructor` threw there too), so only the verb level is new.
Fix: `Object.hasOwn(group.verbs, first)` and `Object.hasOwn(GROUPS, name)`, with one grammar test for `task constructor`.

### M3 · Minor · `where` and `when` of a reopen may hold line breaks

`src/core/tasks.ts:138-139` checks only that `where` is not blank; `when` is unchecked; both are printed inside one line at `src/cli/tasks.ts:20-21` (`reopened by … (${said}):`), while title and step are refused with `ONE_LINE`.
Fix: refuse `where` and a non-null `when` that match `ONE_LINE` in the `reopened` case, with the existing core test extended.

### M4 · Minor · help text layout

`src/cli/grammar-tasks.ts:121`: `--built-from ARTEFACT the artefact …` leaves one space where the column is 22 wide; `src/cli/verbs.ts:14` gives `built-from set the artefact …` the same collapse in `lodge task -h`.
`grammar-tasks.ts:96` lists the positionals (`TITLE`, `TASK`, `FILE`, `PERSON`) under `options:`, where the existing help (`src/cli/grammar-threads.ts`) has `positional arguments:`.
Fix: put positionals under `positional arguments:`, and break the help onto the next line when the name is wider than the column, as the existing argparse-shaped help does.

### M5 · Minor · a `done` mark shows as a plain state in the list

`src/cli/tasks.ts:9`: `task list` and every changed-task line print `· done ·` with no who; only `task show` names who marked it (line 17).
Once B lets a session mark its task done, the list shows a session's claim as a state (s-jqh7hf).
Fix, in B at the latest: the head line names the marker for a done task (`done by agent planner`), or labels a session's mark "reported".

### M6 · Minor · what the tests leave uncovered

- `tests/cli/task-output.test.ts` covers `show` and `reopen` only; mutations of `src/cli/tasks.ts` survive it for list indentation, `no tasks`, the `tasks:` block of `show`, the task text, the empty step, and `--text FILE` on `new`; each of these is caught by `tests/e2e/tasks.test.ts`, so nothing is unguarded.
- `where: where ?? ""` at `src/cli/tasks.ts:78` survives every test (mutated to `"cli"`): the CLI's reopen always meets the agent refusal first, so a person's reopen through the command is untested until the command has a person credential.
- Step and assign are last-writer-wins with no base revision: two agents setting a step at once both succeed, both events are kept, and the projection shows the later; nothing is lost from the events.
  Racing `done` on a plan against a new child under it, twenty rounds over one database, never left a done plan with an open child (writes are serialised by `touchHead` in one transaction, `src/store/tasks.ts:70`).
  Say so in the guide or the report for B, whose steps reports are the same shape.

## Checked without a finding

- Point 1: every rule fails a test when removed (scratch copy, mutations of `src/core/tasks.ts`, `src/app/tasks.ts`): done with open children (3 tests), a task as parent (3), a plan with a parent (1), a done plan taking a child (1), a child reopened under a done plan (1), the assignee check (6), the agent reopen (4), who on the step mark (2).
- Point 2: `rebuild` deletes and replays `tasks` (`src/store/events.ts:126`), including reopen and children (`rebuild_replays_tasks`); IDs are a `(project, id)` primary key, minted against the project's own tasks, a clash refused inside the transaction.
- Point 3: every task query filters by project (`src/store/task-events.ts:14`, `src/store/tasks.ts:46`); a token of another project is refused by `authenticate` before `operate` (`tests/api/tasks.test.ts:137`); refusal messages name only the ID sent and members of the caller's own project.
- Point 4: existing output changes only in `TOP_HELP` and the invalid-choice list (`, task`), both pinned; `tests/parity.json` is untouched; `tests/core/front-door.test.ts` gains `tasks.ts` and `work-items.ts` as TypeScript-only extras, the same treatment as `errors.ts`.
- Point 5: `Store.workItem(id: string): Promise<{ id: string; title: string } | null>` at `src/app/ports.ts:69`, filtered by the store's project; a mutation dropping the filter fails `work_item_answers_a_task_of_this_project_and_null_otherwise`.
- Point 7: `bun test tests/structure` passes (225 tests); no file under `src/` over 184 lines; `core/tasks.ts` imports only `core`, `app/tasks.ts` only `#core` and `app`; no em-dash or American spelling in added lines; all files 100644.
