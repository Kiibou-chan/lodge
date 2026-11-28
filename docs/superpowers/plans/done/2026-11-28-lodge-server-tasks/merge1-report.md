# Merge task after wave 1: report

Model: Claude Opus 5.5 (claude-opus-5-5) for every step, one agent, no subagents.
Worktree `server-tasks`, branch `server-tasks`, base 6baefb1 (U and W merged).

Note at start: the index held a staged mode change (100755 to 100644) of `docs/superpowers/plans/2026-11-28-lodge-server-tasks.md`, not mine; unstaged it so `git merge` would run, and redid it in step 2.

## Step 1: merges

Merge of `server-tasks-a`: 796df15. Conflicts, all unions:
- `ts/src/cli/commands.ts`: W's `waiting-all` case and A's `task` case, both kept.
- `ts/src/cli/grammar.ts`: the declaration lookup excludes both `"waiting-all" | "task"`.
- `ts/tests/app/front-door.test.ts`: W's and A's extra names, both kept.
- `TOP_HELP` (`ts/src/cli/grammar-data.ts`) did not conflict: of the four slices only A changed it (the `task` line after `close`); U, W, and T leave it alone, so A's line is the merged line, two-column layout intact, and the pinned lists (`tests/cli/grammar.test.ts:164`, `tests/e2e/help-lists-every-command.test.ts`) already end in `task`.
  Mine, open: the `ask` line still says "open a thread on a record"; T makes it take `k-` too. Left, since changing help text is not a merge's job; cost if wrong: one line later.

Merge of `server-tasks-t`: a5c7970. Conflicts and rulings:
- `ts/src/store/schema.ts`: migration 4 = `tasks`, migration 5 = `work_threads`; both in `Tables`.
- `ts/src/store/events.ts` `rebuild`: clears `tasks` and `work_threads`.
- `ts/tests/store/database.test.ts:47,57,207`: version pins at 5.
- Head seam: one mechanism, A's list, now a map of exact kinds, `WORK_ITEM_EVENTS: ReadonlyMap<string, Apply>` in `ts/src/store/events.ts`; T's `KEEP_HEAD` and its default-branch call removed; the tail is A's `if (row.kind !== "project")` head bump (T's set held `"project"` too, which the project case sets itself, so equal).
  A's prefix match `startsWith("task-")` replaced by `TASK_EVENTS: Record<TaskChange["change"], string>` in `ts/src/store/task-events.ts` (the record type forces every change to be listed); `store/tasks.ts` writes `TASK_EVENTS[change.change]`; `applyTaskEvent` and `applyWorkThreadEvent` now return `Promise<void>` and no longer check the kind.
- `Store.workItem`: declared once in `ts/src/app/ports.ts`; `SqliteStore` keeps A's implementation (task table of this project); `MemoryStore` keeps T's (answers from `workItems`, records `askedFor`), A's null stub dropped; `Forwarding` keeps one method.

## Head seam, exact kinds

`task-created`, `task-assigned`, `task-step`, `task-built-from`, `task-done`, `task-reopened`, `work-thread` (later steps add to this list).

## Step 2: file modes

95e3180: `docs/superpowers/plans/2026-11-28-lodge-server-tasks.md` 100755 to 100644; after it the 100755 list equals `origin/main`'s (only `docs/superpowers/plans/done/2026-11-02-lodge-server-api/task-8-review.md`, executable on main too, left).
The worktree has `core.fileMode=false` and files on disk are 0700, so `git commit -- <path>` re-reads the disk mode and undoes `--chmod`; commit the index instead.

## Step 3: `lodge ask k-…` (4e984cd, 1df7148 format)

- `ts/tests/e2e/work-threads.test.ts`: `ask_reply_close_about_a_real_task` (ask, `threads` lists it with the task's title, reply, `thread` shows both, close, no file under `lodge/threads/`); `ask_about_a_task_not_in_this_project_exits_2` for a missing `k-` and for another project's task.
- `ts/tests/e2e/server.ts` `TestServer.task(project, id, title)` and `ts/tests/e2e/project.ts` `Project.task(id, title, inProject = "work")`: a task made through `SqliteTasks`, the project created first if missing.
- The wiring itself landed with the merge (A's `SqliteStore.workItem`); the new test passed first time, so it was seen to fail by pointing `workItem` at a wrong ID.

## Step 4: reopen reason as a thread message (ebf0d3f)

- `ts/src/app/tasks.ts` `reopenTask(tasks, lodge, actor, { id, reason, where, when })`: `tasks.reopen` first (refuses an agent), then `lodge.reply` in the open thread about the task, or `lodge.ask(id, Raises.DOUBT, …)`, `by` = the person, with `where` and `when`; through `writeMessage`, so not held (the person writes as themselves).
- `ts/src/api/tasks.ts` `taskOperation(options, args, project, actor, lodge)`; `ts/src/api/operations.ts` builds the lodge before the task branch.
- Test first: `ts/tests/api/tasks.test.ts` `a_reopen_reason_is_the_persons_message_in_a_thread_about_the_task` (two reopens, one thread, two messages by the person, the first `when` kept); failed with no thread, passes now.
- Mine, cost if wrong: a new thread is a doubt, not a question (one word to change); the reopen and the message are two writes, so if the message write fails the task is reopened with the reason on its event and the call answers the error (an outbox or one transaction across both would be the fix).

## Slice T fix round (ab8406e), from `t-review.md`

- I1: `readState` no longer reads work threads (`ts/src/app/state.ts`); `withWork(store, state)` in `ts/src/app/work-threads.ts` adds them for the thread operations only (`writeMessage`, `listOpen`, `show`, `waiting` in `app/threads.ts`, and `waitingAll` in `app/reads.ts`); a stored text that does not parse is left out and listed in `read.unrecorded` with path `work thread q-…`.
  Tests: `tests/app/work-threads.test.ts` `a_work_thread_text_that_does_not_parse_is_a_listed_problem_not_a_failure`, `tests/store/work-thread-flows.test.ts` `a_bad_work_thread_text_leaves_record_reads_working` (the reviewer's scratch test, turned round); seen failing with the parse throwing.
- M1: `publishWorkThread` writes its approval as `work-approved` (`ts/src/store/work-thread-events.ts` `WORK_APPROVED`), in the head seam, applied by the same `settleHold` as `approved` (`ts/src/store/events.ts`); `held`, `approved`, and `declined` unchanged. Test `approving_a_work_thread_message_leaves_the_tree_revision_alone` (`tests/store/work-threads.test.ts`), also through rebuild.
- M2: `publishWorkThread` answers REJECTED when `files` holds `lodge/threads/<id>.md`, so `writeMessage` re-mints. Test `a_work_thread_is_refused_under_the_id_of_a_record_thread`. The reverse (a record publish checking `work_threads`) is not built.
- M4: one parse, `parseWorkThreads(rows, people) → { threads, problems }` in the new `ts/src/core/work-threads.ts`, used by `withWork` and the role scan in `store/projects.ts` (which ignores the problems, as before).
- M5, M6: `workItemKind` moved to `ts/src/core/work-items.ts`, built on A's `isWorkItemId`; the regex copy is gone; the core front-door test allows `work-items.ts` and `work-threads.ts` by file, name list empty.
- M7: `ThreadShown.subject` is the work item's title (open or closed); `lodge thread q-…` prints it. Test `show_of_a_work_thread_gives_its_subjects_title_open_or_closed`.
- M8: the port below; migration 5 gains `cursors text not null, session text, options text` (amended in place: it has reached no server).
  A cursor list is kept per thread: an event that brings the message count to n appends its own `seq` for each new message, so message i's cursor is the event that added it.
- Lifted from the review's scratch: `tests/store/work-thread-flows.test.ts` (held, approved, replied, closed, rebuild equal; racing replies; decline and wrong approver; other project unreachable; plus I1 and M1).
- Open: M3 (work threads skip the append-only rules of `check-immutable.ts`), M9 (`app/threads.ts` is 275 of 300 lines; slice E will cross it unless the work-thread branch of `writeMessage` moves into `app/work-threads.ts`).
  Mine: slice W's cross-project list stays record-only (`waitingIn({ ...state, work: NO_WORK })` in `app/waiting-across.ts`), as step 5 asks; before this fix it picked up work threads by accident through `readState`.

## Slice A fix round (b55a4b2), from `a-review.md`

All tests below written first and seen failing (8 of 8) before the code; I3's also by mutating the port call to `false`.
- I1: exact kinds (`TASK_EVENTS` record, `ts/src/store/task-events.ts`), done at the T merge; test `a_kind_that_only_starts_like_a_task_kind_fails_replay` (`tests/store/work-threads.test.ts`): a `task-unknown` event makes `rebuild` throw `unknown event kind: task-unknown`.
- I2: `positional`, `option`, `flag`, `verb` moved to `ts/src/cli/verbs.ts` and exported; `verb` takes the group first; `grammar-tasks.ts` calls `verb("task", …)`. Help output checked byte for byte: `task -h`, every `task <verb> -h`, and `-h`, at HEAD and after, identical (5164 bytes).
- I3: `SqliteTasks` third constructor argument `artefactExists(project, id)`, default answering true; called on `created` and `built-from` when `builtFrom` is a well-formed `a-` ID; false gives `NotFound("no artefact named a-…")`, nothing recorded. Test `an_artefact_a_task_is_built_from_must_exist_in_the_project` (`tests/store/tasks.test.ts`).
  Mine: the brief said `artefactExists(id)`; I added `project`, since every task query is project-scoped (review point 3) and an ID-only lookup would answer for another project's artefact. Cost if wrong: drop one argument.
  Mine: it is called before the write transaction, not inside it (the bun SQLite connection is single, so a lookup through `database.db` inside `transaction()` would wait on itself); C's lookup sees artefacts as of just before the write. Harmless while artefacts are never deleted; if they can be, C passes the transaction instead (signature change in one file).
- M1: `taskRefusal(tasks, people, change, byPerson)` refuses a `reopened` change from a non-person with a new refusal kind `forbidden`, mapped to `Forbidden` (403) in `taskError`; `ProjectTasks.reopen`'s own check is gone; `SqliteTasks` and `MemoryTasks` pass `actor.kind === "person"`. Tests `only_a_person_sends_a_task_back_whatever_the_port` (core) and `the_port_refuses_an_agents_reopen` (store). The refusal comes before the task lookup, as the service's did, so an agent still gets 403 for a missing task.
- M2: `Object.hasOwn` for `group.verbs` (`verbs.ts`), `GROUPS`, and `DECLARATIONS` (`grammar.ts`; the third was the same hole one line on). Tests: `task constructor` in `task_usage_errors_exit_2`, and `a_name_off_the_object_prototype_is_an_invalid_command` (`constructor`, `toString`, `__proto__`).
- M3: `where`, and `when` if given, refused when they match `ONE_LINE` (`sending a task back needs where on one line` / `… when on one line`). Test `a_reopens_where_and_when_are_one_line`.
- M5: the task line (`taskLine`, `ts/src/cli/tasks.ts`, used by `list`, `show`'s head, and every changed-task line) prints `done by <actor>` for a done task. Test `list_names_who_marked_a_task_done`; `tests/e2e/tasks.test.ts` lines 104 and 125 now expect `· done by agent ·`.
- Open: M4 (help layout: `--built-from ARTEFACT` collapses the column, positionals under `options:`; costs more than a line because it means a wrapping rule in `verb`) and M6 (coverage notes; nothing unguarded, per the review). M6's note for B stands: step and assign are last-writer-wins, writes serialised by `touchHead`.

## Step 5: `waiting-across`

Not extended. `ts/src/app/waiting-across.ts` compiles and its tests pass (`tests/app/waiting-across.test.ts`, `tests/api/waiting-across.test.ts`: 9 pass). It stays record-only through `NO_WORK` (see the T round).

## Signatures for the sessions and artefacts builders (as of b55a4b2)

Task port and service, `ts/src/app/tasks.ts`:
```ts
export interface Tasks {
  tasks(project: string): Promise<readonly Task[]>;
  change(project: string, actor: Actor, change: TaskChange): Promise<Task>;
}
export function taskError(refusal: TaskRefusal): LodgeError;
export class ProjectTasks {
  constructor(port: Tasks, ids: IdSource, project: string, actor: Actor);
  create(fields: NewTask): Promise<Task>; show(id: string): Promise<TaskShown>; list(): Promise<TaskListed>;
  assign(id: string, assignee: string | null): Promise<Task>; step(id: string, step: string): Promise<Task>;
  done(id: string): Promise<Task>; builtFrom(id: string, builtFrom: string | null): Promise<Task>;
  reopen(id: string, reason: string, where: string, when: string | null): Promise<Task>;
}
export async function reopenTask(tasks: ProjectTasks, lodge: Lodge, actor: Actor,
  { id, reason, where, when }: { id: string; reason: string; where: string; when: string | null }): Promise<Task>;
```
Core, `ts/src/core/tasks.ts`: `taskRefusal(tasks: ReadonlyMap<string, Task>, people: ReadonlySet<string>, change: TaskChange, byPerson: boolean): TaskRefusal | null`; `changedTask(before: Task | undefined, change: TaskChange, at: string, by: string): Task`; `TaskRefusal.kind: "usage" | "not-found" | "conflict" | "forbidden"`.
Store, `ts/src/store/tasks.ts`:
```ts
export class SqliteTasks implements Tasks {
  constructor(database: LodgeDatabase, clock: Clock,
    artefactExists: (project: string, id: string) => Promise<boolean> = async () => true);
}
```
C wires its lookup at `ts/src/main.ts:95` (and `tests/api/world.ts:62`, `tests/e2e/server.ts:54`).

Work items, `ts/src/core/work-items.ts`: `type WorkItemPrefix = "k" | "a" | "r"`; `isWorkItemId(prefix: WorkItemPrefix, text: string): boolean`; `workItemKind(id: string): WorkItemKind | null` (`"task" | "artefact" | "session"`).
Store port, `ts/src/app/ports.ts`:
```ts
workItem(id: string): Promise<{ id: string; title: string } | null>;   // tasks only for now
workThreads(about?: string): Promise<readonly WorkThreadRow[]>;
publishWorkThread(write: WorkThreadWrite, message: string, approves?: number | null): Promise<PublishOutcome>;
interface WorkThreadRow { id; about; text; seq: number; cursors: readonly number[]; session: string | null; options: readonly string[] | null }
interface WorkThreadWrite { id; about; base: string | null; text; messages: number; session?: string | null; options?: readonly string[] | null }
```
B and C answer `workItem` for `r-` and `a-` by extending `SqliteStore.workItem` (`ts/src/store/sqlite-store.ts`), and `MemoryStore.workItems` in `tests/app/fakes.ts`.
Work-thread reads: `parseWorkThreads(rows, people): { threads: ReadonlyMap<string, Thread>; problems: readonly Problem[] }` (`ts/src/core/work-threads.ts`); `withWork(store: Store, state: State): Promise<WithWork>`, `NO_WORK`, `subjectOf(store, state, ref): Promise<string>` (`ts/src/app/work-threads.ts`).

Verb grammar, `ts/src/cli/verbs.ts`:
```ts
export function positional(name: string, metavar: string, required = true): Action;
export function option(name: string, metavar: string, choices: readonly string[] | null = null): Action;
export function flag(name: string): Action;
export function verb(group: string, usage: string, summary: string, actions: readonly Action[],
  lines: readonly string[]): Declaration & { readonly summary: string };
export interface VerbGroup<C> {
  readonly summary: string;
  readonly verbs: Readonly<Record<string, Declaration & { readonly summary: string }>>;
  readonly command: (verb: string, values: Readonly<Record<string, unknown>>) => C | string;
}
export function parseVerbs<C>(argv: readonly string[], name: string, group: VerbGroup<C>, extras: readonly string[]): C | Exit;
```
Adding a group (`session`, `artefact`): a `ts/src/cli/grammar-<x>.ts` with `export type XCommand = { readonly kind: "<x>" } & (…)` and `export const XS: VerbGroup<XCommand>`; an entry in `GROUPS` (`ts/src/cli/grammar-data.ts:27`, whose type `VerbGroup<TaskCommand>` widens to `VerbGroup<TaskCommand | XCommand>`); `| XCommand` in the `Command` union and `"<x>"` in the `Exclude<…>` of `ts/src/cli/grammar.ts`; a `case "<x>"` in `ts/src/cli/commands.ts`; a line in `TOP_HELP` and the pinned lists (`tests/cli/grammar.test.ts`, `tests/e2e/help-lists-every-command.test.ts`). B and C both touch these five places, so expect a union conflict in each at their merge.

Event apply pattern: a module `ts/src/store/<x>-events.ts` exporting exact kind strings and `apply<X>Event(tx: Transaction<Tables>, row: Selectable<Tables["events"]>): Promise<void>`; its kinds go into `WORK_ITEM_EVENTS` (`ts/src/store/events.ts`), which runs before the record `switch` and does not bump `heads.rev`; `rebuild` deletes its table. A kind not in the map and not in the switch fails replay with `unknown event kind`.

Adding a migration: append to `MIGRATIONS` in `ts/src/store/schema.ts` (now 5: 4 `tasks`, 5 `work_threads`), add the table to `Tables`, clear it in `rebuild` (`ts/src/store/events.ts`), move the version pins in `tests/store/database.test.ts` (lines 47, 57, 207). B and C both add one: whichever merges second renumbers.

## Step 6: gates, at b55a4b2

- `sh scripts/check-ts.sh` (11:0x, alone): biome clean (72 infos), tsc clean, depcruise no violations (410 modules), knip clean; bun test 2348 pass, 1 fail, of 2349: `tests/api/challenge-limit.test.ts` "1001 sign-in options retain exactly the newest 1000 challenges" timed out at 5000 ms, the known load timeout named in the brief; it passes with `--timeout 60000` (full suite that way: 2349 pass, 0 fail).
- `sh scripts/check.sh`, 11:03:20 to 11:05:57, exit 0: ruff format (841 files already formatted), ruff check passed, mypy no issues (195 source files), vulture clean, pytest 1399 passed, `lodge check --gate` passed, check-ts 2349 pass 0 fail (challenge-limit passed this run), differential against lodge 0.2: 625 records, 12 areas, 172 queries, 637 rewritten files, 0 differences, its bun test 1 pass.
  Nothing failing predates the build.

## Open points

- From T: M3 (work threads skip the append-only rules), M9 (`app/threads.ts` 275 of 300 lines).
- From A: M4 (help layout), M6 (coverage notes).
- Mine, listed above with costs: reopen opens a doubt; reopen and its message are two writes; `ask` help still says "on a record"; W stays record-only; migration 5 amended in place; `artefactExists` takes `project` and runs before the write transaction.
