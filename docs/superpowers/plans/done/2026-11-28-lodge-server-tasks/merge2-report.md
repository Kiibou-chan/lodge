# Merge task after wave 2: report

Model: Claude Opus 5.5 (claude-opus-5-5) for every step, one agent, no subagents.
Worktree `server-tasks`, branch `server-tasks`, base 96c58f8.

## Part 1: slice B (`origin/server-tasks-b`, d174aa0)

Merge clean: B was cut from 96c58f8, the branch head, so no conflicts and no rulings; `git merge --no-ff` for a merge commit.
No `100755` in `git diff --cached --summary`; no `ts/.*.bun-build` stray.

Gate on the merged tree (`sh scripts/check-ts.sh`, log kept outside the repository, load average 38): biome clean (100 infos), tsc clean, depcruise no violations (426 modules), knip clean; bun test 2415 pass, 3 fail of 2418, all timeouts:
- `tests/api/challenge-limit.test.ts` (5000 ms): alone at default timeout still timed out once under load; alone with `--timeout 60000` 2 pass (as merge 1 accepted it).
- `tests/e2e/binary.test.ts` compile hook: alone with `--timeout 120000` 2 pass.
- `tests/structure/repository.test.ts` `repository_has_no_violations` (5607 ms, not on the brief's list): alone at default timeout 1 pass.
Stray `ts/.*.bun-build` files from the killed compiles deleted, none committed.

Commit 3a7b4ae (merge), pushed to `origin/server-tasks`.

## Part 2: slice C (`origin/server-tasks-c`, b4251ff)

Merge commit fa745de (local until the gate). 16 files conflicted, all as foretold; rulings:
- Unions, B's line then C's: `api/operations.ts` (fields and dispatch), `api/options.ts` (`runs`, `artefacts`), `cli/commands.ts` (`session`, `artefact` cases), `store/events.ts` (`RUN_EVENTS` and `ARTEFACT_UPLOADED` in `WORK_ITEM_EVENTS`; `rebuild` clears `runs` and `artefacts`), `tests/app/front-door.test.ts`, `tests/e2e/help-lists-every-command.test.ts`.
- `store/schema.ts`: migration 6 = `runs` plus `tasks.session`, migration 7 = `artefacts`; `Tables` has both. `tests/store/database.test.ts:47,57,207` pin 7.
- `app/writes.ts` `mintUnused` prefix `"d" | "s" | "q" | "k" | "r" | "a"`.
- `cli/grammar.ts`: `| SessionCommand | ArtefactCommand`, `Exclude<…, "waiting-all" | "task" | "session" | "artefact">`. `cli/grammar-data.ts`: `GROUPS: VerbGroup<TaskCommand | SessionCommand | ArtefactCommand>`, entries `task, session, artefact`; `TOP_HELP` by hand, `session` line then `artefact` line. `tests/cli/grammar.test.ts:165` ends `task, session, artefact`.
- `main.ts`, `tests/api/world.ts`, `tests/e2e/server.ts`: `runs: new SqliteRuns(…)` and `tasks: tasksCheckingArtefacts(…)`, `artefacts`; B's bare `new SqliteTasks(database, clock)` dropped (it would have skipped the artefact check).
- `tests/e2e/project.ts`: one private `execute(cwd, env, argv): Ran`; `runIn` and `runBytes` pass `{ LODGE_TOKEN }`, `runWith` its env.
- `store/sqlite-store.ts` `workItem`: task (B), else session (B), else artefact. `artefactName` became `artefactHead(db, project, id): { name, task } | null` (`store/artefact-events.ts`).
  Ruling, `WorkItem` of an artefact: `{ id, title: name, parent: <its task>, creator: null }`. parent = the task it belongs to, so a session check reaches the task through one more `workItem`; creator null because an upload event records no session (B's call 3: only task and run events name the session). Cost if wrong: wave 3 wanting the uploading session needs `eventBody` on the upload and a column.
  `tests/store/artefacts.test.ts` `the_store_names_an_artefact_as_a_work_item` expects the four-field shape.

## Part 2: joins after the merge (each a commit, tests first)

- cd744f2, upload and artefact threads by `ownTask`.
  `ProjectArtefacts.add` (`ts/src/app/artefacts.ts`): C's private `mayUpload` is gone; `ownTask(actor, task, await tasks.creator(project, task.id))`, refusal `Forbidden("session r-… uploads only to its task k-… and the tasks it created under it, not to k-…")`. A person and a project token: `ownTask` answers true, as slice C's plan text ("who may upload is `ownTask`") and C's stand-in both gave them.
  `sessionMayWriteAbout` (`ts/src/app/work-threads.ts`): for an `a-` subject it reads the artefact's work item, then its `parent` task's, and applies `ownTask` to that task; refusal text now ends "…the tasks it created under it, their artefacts, and itself".
  Tests (`ts/tests/api/session-scope.test.ts`, real session tokens from `session-start`): `a_session_uploads_to_its_task_and_the_tasks_it_created_only` (own task and own child pass; another task and a child the person made refused 403; the project token uploads to both); `a_session_writes_threads_about_the_artefacts_of_its_own_work_only` (ask, reply, close about its own task's artefact pass; ask, reply, close about another task's artefact refused). Seen failing (4 of 6, the two old ones on the new message), then passing. `tests/app/artefacts.test.ts` now uses B's `agent(role, session)` in place of the hand-built actor.
  Mine: a session uploads to children it created too, since `ownTask` says so (C's stand-in allowed its exact task only). Cost if wrong: one `task.id === session.task` check in `add`.
- 94014b4, `SqliteTasks`'s third argument `artefactExists` is required (`ts/src/store/tasks.ts`). The only `src` caller is `tasksCheckingArtefacts`; the store tests build tasks through `tasksOf(database, clock)` in `ts/tests/store/support.ts` (the server's factory), `tests/store/tasks.test.ts:144` keeps its own lookup. Guard is tsc: a two-argument call fails TS2554 (checked with a probe line, removed).
- 5b4856e, `ask` help: "open a thread on a record or work item: a doubt or a question", in `ask -h` (`ts/src/cli/grammar-threads.ts`) and `TOP_HELP` (one line, fits the column). Test `ask_help_says_it_takes_a_record_or_a_work_item` (`tests/cli/grammar.test.ts`), seen failing. The Python lodge 0.2 line (`src/lodge/cli/threads.py:56`) left: 0.2 takes records only.
- 5da779a, `ts/src/app/ports.ts` comments: `workItem` and `WorkItem` name artefacts; B's `SessionRef` comment had landed above `WorkItem`, moved back.
- `plainNameProblem` (`ts/src/app/write-attachments.ts:6`): one implementation, called by attachments (`:27`) and artefacts (`artefacts.ts`); the merge added none.
- `ts/src/app/threads.ts`: untouched, 276 lines.

## Signatures wave 3 calls (as of 5da779a, all from `#app` unless said)

```ts
interface SessionRef { readonly id: string; readonly task: string }
type Actor = { kind: "person"; name: string } | { kind: "agent"; role: string | null; session: SessionRef | null };
function agent(role: string | null = null, session: SessionRef | null = null): Actor;
function ownTask(actor: Actor, task: Pick<Task, "id" | "parent">, creator: string | null): boolean; // app/session-rules.ts
function mayStart(actor: Actor, task: Task, agent: string): boolean;     // person or project token
interface WorkItem { readonly id: string; readonly title: string; readonly parent: string | null; readonly creator: string | null }
//   task: parent task, creating session; artefact: its task, null; session: null, null
// Store.workItem(id: string): Promise<WorkItem | null>
interface Tasks { tasks(project); change(project, actor, change); creator(project: string, id: string): Promise<string | null> }
interface Runs { runs(project); start(project, actor, start: RunStart, credential: { token: AgentToken; hash: string }); change(project, actor, change: RunChange) }
class ProjectRuns { constructor(port: Runs, tasks: Tasks, ids: IdSource, clock: Clock, project: string, actor: Actor); start; steps; status; heartbeat; usage; end; show; list }
interface Artefacts {
  artefacts(project: string, task?: string): Promise<readonly Artefact[]>;
  upload(project: string, actor: Actor, upload: ArtefactUpload): Promise<Artefact>;
  bytes(project: string, id: string, version: number): Promise<Uint8Array | null>;
}
class ProjectArtefacts { constructor(port: Artefacts, tasks: Tasks, ids: IdSource, project: string, actor: Actor); add; list(task: string | null); show(id); get(id, version: number | null) }
interface TokenCounts { input; output; cacheRead; cacheWrite }  // home: ts/src/app/run-model.ts
type Usage = Readonly<Record<string, TokenCounts>>;               // same; hook imports them from #app
// #store
new SqliteTasks(database, clock, artefactExists: (project: string, id: string) => Promise<boolean>);  // required
tasksCheckingArtefacts(database, clock, artefacts: SqliteArtefacts): SqliteTasks;  // the wiring to use
new SqliteRuns(database, clock); new SqliteArtefacts(database, clock); SqliteArtefacts.exists(project, id)
```
Migrations now 7 (6 `runs` + `tasks.session`, 7 `artefacts`); a wave-3 migration is 8 and moves the pins in `tests/store/database.test.ts:47,57,207`. `WORK_ITEM_EVENTS` exact kinds now add `run-started`, `run-reported`, `run-ended`, `artefact-uploaded`; `rebuild` clears `runs` and `artefacts`. `mintUnused` prefixes `"d" | "s" | "q" | "k" | "r" | "a"`. Verb groups: `task`, `session`, `artefact`.

## Calls, with cost if wrong

1. Artefact `WorkItem`: parent = its task, creator = null (above). Cost: an upload-session column if wave 3 needs it.
2. A session uploads to the children it created, by `ownTask`. Cost: one check.
3. Thread scope on an artefact goes by its task's `ownTask`, not by who uploaded it, so a session may write about any artefact on its own task, the person's uploads included. Cost: needs the uploading session (call 1) to narrow.
4. Pins moved to 7, not replaced by a read-back (B review M2's alternative); the brief asked for 7. Cost: the next migration moves three lines again.
5. Commits made locally and pushed together after the full gate, not one push per commit, so nothing ungated reaches origin. Cost: none to the tree.

## Also seen

- `ts/src/cli/guide.md`: mentions neither `lodge session` nor `lodge artefact` (C noted artefacts); an agent learns them only from `lodge -h`.
- `ts/.*.bun-build`: strays from killed compiles, again this run; a `ts/.gitignore` line `.*.bun-build` would end the trap.
- `tests/e2e/binary.test.ts:10`: its `beforeAll` compile under bun's 5 s default fails the gate under this machine's load in every run so far (A, B, C, both merges); a hook timeout would keep load out of the gate.
- `tests/structure/repository.test.ts` `repository_has_no_violations`: at 5.6 s under load it joins the load-timeout list.
- B review M3 (record and thread events by a session do not name it) and B's `tokenFor`/`revokeTokenIn` full scans: unchanged, open.
- C review M-5: `rebuild` loads every event body at once, artefact bytes included: unchanged, open.

## Part 2 gate, on 5da779a (load average 13 to 30)

`sh scripts/check.sh` (log kept outside the repository): ruff format (841 files already formatted), ruff check passed, mypy no issues (195 files), vulture clean, pytest 1399 passed, `lodge check --gate` ok; inside `check-ts.sh`: biome clean (infos only), tsc clean, depcruise no violations (441 modules), knip clean; bun test 2476 pass, 3 fail of 2479, all timeouts. `check.sh` stops at that exit, so `scripts/differential.sh` ran separately afterwards (log kept outside the repository): 625 records, 12 areas, 172 queries, 637 rewritten files, 0 differences, exit 0.
Tests re-run alone:
- `tests/api/passkeys.test.ts` `sign_in_flood_does_not_evict_pending_registration` (6237 ms): whole file at the default timeout, 25 pass.
- `tests/api/challenge-limit.test.ts`: at the default timeout it timed out once more (load 30); with `--timeout 60000`, 2 pass.
- `tests/e2e/binary.test.ts` compile hook: with `--timeout 120000`, 2 pass.
No `.bun-build` strays left, none committed; no `100755` in the pushed range.
Pushed fa745de, cd744f2, 94014b4, 5b4856e, 5da779a; `origin/server-tasks` = 5da779a.

## Open points

- Calls 1 to 3 above (artefact creator null; session uploads to its own children; artefact thread scope by task).
- From B: review M3 (record and thread events by a session do not name it); a run whose token is revoked through its minter is not ended (B call 1); full token scans.
- From C: review M-5 (`rebuild` memory); guide does not mention sessions or artefacts.
- From earlier: T M3 (work threads outside the append-only rules), `app/threads.ts` at 276 of 300 (unchanged here), A M4 help layout.
- challenge-limit passes alone only with a longer timeout under this load, as at merge 1.

# Wave 3

## Part 3: slice F (`origin/server-tasks-f`, 949f119, cut from 3a7b4ae)

Merge 434a242. Conflicts and rulings:
- `ts/src/cli/commands.ts`: F's `runSession(…, io.env, place)` and C's `artefact` case, both kept. F's `LODGE_SERVER` line (`place = io.env["LODGE_SERVER"] ? namedServer(…) : serverOf(settings)`) merged clean, so `lodge artefact` goes to `LODGE_SERVER` too.
- `ts/src/cli/files.ts`: C's exported `fileFailure(path, error, verb)` replaces F's private `cannotRead` (same text for `verb = "read"`); F's `decoded` and `readRegular` beside C's `readBytes`; `readExact` uses both.
- `ts/src/cli/grammar-data.ts` `TOP_HELP` by hand: the wave-2 text (`ask` "record or work item", `session`, `artefact`) with F's two-line `hook` entry. Pinned lists unchanged (F adds no command).
- `ts/src/main.ts`: `#cli` import gains `hookSender, readTranscripts`; `#git` keeps `writeBytes`. Wiring merged clean: `tasksCheckingArtefacts`, `artefacts`, `writeBytes`, `terminal`, and F's `reporting.send`.
- `ts/tests/e2e/project.ts`: imports `hookSender, readTranscripts, run` from `#cli`, `writeBytes` from `#git`, `runHook` from `#hook`.

## Ruling on F's call 9 (FIFO-safe reads): it stepped round the rule

The file-writing rule (`ts/tests/structure/calls.ts:181-201`) refuses an `open`/`openSync` whose flags are not a string literal because such flags can't be checked for write bits. F moved the same numeric flags into `createReadStream(path, { flags: … as unknown as string })` and `readFileSync(path, { flag: … })`, calls the rule doesn't inspect at all, so `O_WRONLY | O_CREAT` in the same place would pass unseen. That keeps the letter and loses the intent.
50161f3, code only, rule untouched:
- `readBounded` (`ts/src/cli/transcript.ts`): `stat` (or `lstat` for subagent files, in place of `O_NOFOLLOW`), refuse a non-regular file, `open(path, "r")` from `node:fs/promises`, `file.stat()` must be a regular file with the same `dev` and `ino` (a swap after the look is refused), then read in 64 KiB chunks to at most `largest + 1` bytes. The bound never consults a size.
- `readRegular` (`ts/src/cli/files.ts`): `statSync`, `openSync(path, "r")`, `fstatSync` with the same check, `readFileSync(fd)`.
- Lost, my call: a FIFO swapped in between the look and the open now blocks the open (F's `O_NONBLOCK` read it as empty), until Claude Code ends the hook (10 s; SessionEnd's budget). It needs someone racing the hook with write access to `~/.claude/projects` or the repository, who can already forge the transcript. A standing FIFO, the case F's tests and the review drove, is refused by the look. Cost if wrong: putting `O_NONBLOCK` back needs a rule change the author rules on (teaching the rule that a flag expression built only from `O_RDONLY | O_NONBLOCK | O_NOFOLLOW` is a read), not a way round it.
- Test `transcripts_are_null_when_the_main_one_is_a_fifo_or_a_link_to_one` (`ts/tests/cli/subagent-transcripts.test.ts`, 2 s timeout). It passes on F's code and on mine; with the regular-file check removed it hangs and fails at 2000 ms (mutation checked, restored). F's FIFO tests for settings, hook context, and subagents pass.

## Gate, on 50161f3 (load 28)

`check-ts.sh` (log kept outside the repository): biome (infos only), tsc, depcruise, and knip clean; bun test 2559 pass, 2 fail of 2561, both timeouts. Re-run alone under `flock heavy.lock`: `tests/api/challenge-limit.test.ts` with `--timeout 60000` 2 pass; `tests/e2e/binary.test.ts` with `--timeout 120000` 2 pass. That gate run started before the lock rule came in; every heavy job since runs under the lock.
No `.bun-build` strays, no `100755` in the pushed range. Pushed 434a242, 50161f3.

Open from F: one decision narrowing d-1zmfdr (`LODGE_SERVER` wins over `.lodge.toml`; the hook's destination rule) is needed and not written (no `lodge add`); a command outside any repository fails even with `LODGE_SERVER` set; `lodge init` with `LODGE_SERVER` creates on that server.

## Part 4, first half: slice E (`origin/server-tasks-e`, 83d8721, cut from 5da779a)

Merge 70b683b. One conflict, `TOP_HELP` (`ts/src/cli/grammar-data.ts`): F's two-line hook entry kept, and the session line ends `usage, end, show, list, ask, messages` (E). Migration 8 and the pins at 8 came with E, nothing to renumber.
Gate `check-ts.sh` under the lock (log kept outside the repository): biome, tsc, depcruise (454 modules), and knip clean; 2579 pass, 1 fail: `tests/api/challenge-limit.test.ts` timeout, alone with `--timeout 60000` 2 pass. Pushed.

## Wave 3, part 4, second half: D (origin/server-tasks-d, 1590b80)

Model: Claude Opus 5.5.

### Conflicts and rulings
- `ts/src/cli/grammar-data.ts` `TOP_HELP`: union; D's `brief` line after `close`, E's `session ... ask, messages`, F's hook lines kept. Pinned lists merged clean (`close, brief, task, session, artefact`).
- `ts/src/cli/sessions.ts`: union of imports (`SessionMessages` from E, `oneLine` from D's `#core`).
- `ts/tests/app/front-door.test.ts`: union (`SessionMessages` plus `Brief`, `taskBrief`, `briefText`).
- The joins are in the merge commit itself (git cannot commit part of a merge); each is test-first and named below.

### Joins
- One cleaner: `HIDDEN` in `ts/src/core/text.ts` is now `[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Variation_Selector}]` (Zl and Zp from E's class; no change to `oneLine`, since `splitLines` breaks on them first). New export `hasHidden(text)`.
- E's `shown`/`UNSHOWN` in `ts/src/app/session-questions.ts` removed; options are `oneLine(option).trim()`. Behaviour change: a newline, tab, U+2028, or U+2029 inside an option becomes a space, not removed ("One\ntwo" was "Onetwo", is now "One two"). Test `an_option_on_several_lines_is_one_line_through_the_one_cleaner` seen failing on `shown`, passing after. Cost if wrong: an option's words run together, as before.
- C's `plainNameProblem` (`ts/src/app/write-attachments.ts`) refuses by `hasHidden`: small change, so done rather than recorded. New refusals: variation selectors (U+FE0F, U+E0100) in attachment and artefact names; test cases added to `ts/tests/app/artefacts.test.ts`, seen failing first. Cost if wrong: a name with an emoji presentation selector that worked before is refused now, with a message naming the character class.
- D's brief lists E's session questions among its open threads through the thread read already (`askAsSession` writes a work thread about the task); pinned by new test `a_sessions_question_is_among_the_briefs_open_threads` in `ts/tests/api/brief.test.ts` (passed first time, so it pins, not fixes).

### Checks asked for
- `page_draws_the_rest_when_the_waiting_list_fails` (`ts/tests/api/page-waiting.test.ts:102`): the merged tree keeps E's version, which makes `lodge.waitingFor` throw and asserts the waiting list's failure line, an empty status, the held list, and the tokens. It breaks only the waiting list, so it tests what its name says (D's older form broke `projects.members`, which is wider).
- `guide.md` (ts and Python): 60 lines each, bound 60.

### Gate (a3940ea, pushed)
- Full `sh scripts/check.sh` under the heavy lock at load 1.3: exit 0, 2611 pass, 0 fail; no timeouts in this run.
- `scripts/differential.sh`: 0 differences. D's indented, cleaned supplied lines in `lodge thread` and `lodge task show` did not show in the comparison, so no normalising and no exclusion were needed.
- No `100755` in the staged summary; no `.bun-build` strays.

### Timeouts across wave 3, each settled by a rerun alone
- `tests/api/challenge-limit.test.ts` (part 4 E gate): passed alone with `--timeout 60000`.
- `tests/e2e/binary.test.ts` compile hook (part 3 F): passed alone with `--timeout 120000`.
- `tests/api/passkeys.test.ts` sign-in flood (part 3 F): passed alone at the default timeout.
- `tests/structure/repository.test.ts` (part 3 F): passed alone at the default timeout.
- Part 4 D gate: none.

### Open points
- Behaviour changes from the cleaner join, if unwanted: Zl, Zp, and line breaks in an option become a space; variation selectors are refused in attachment and artefact names.
- Carried from part 3: a FIFO swapped in between the look and the open in a transcript read blocks until the hook is killed.

## Final round, from the whole-branch review

Model: Claude Opus 5.5.

### Commit 1 (ee579b0): fixes, test-first
- I1: `lodge session messages` (`ts/src/cli/sessions.ts`, `messagesText`) prints `by`, `when`, and `where` through `oneLine` and the text through `suppliedLines`, as `threadText` does. Test `session_messages_prints_a_reply_cleaned_as_a_thread_is` (`ts/tests/e2e/session-questions.test.ts`), the review's hostile reply (ESC, CR, U+202E, a tag character) by a project token, seen failing on the raw output.
- I1, the sweep of every printer in `ts/src/cli`: two more printed supplied text raw, both fixed the same way, each with a test seen failing first (`ts/tests/cli/session-output.test.ts`):
  - `artefactLine` and `versionLine` (`ts/src/cli/artefacts.ts`): kind, name, media type, and `by`;
  - `session start` (`ts/src/cli/sessions.ts`): printed the agent as typed; now the agent and task the server recorded, through `oneLine`.
  Left as they are: the record printers in `ts/src/cli/output.ts` (`problem:`, `check`, `feedback`, `note` lines), which print lodge 0.2's own messages and are what the differential compares with the Python lodge.
- M1: a held message whose ref is a work item or a stored work thread is stored as `work-held`, and its decline as `work-declined`; both are in `WORK_ITEM_EVENTS` (`ts/src/store/events.ts`), so neither moves `heads.rev`. The predicate is `holdsWorkThread` (`ts/src/store/work-thread-events.ts`). A record-thread hold keeps `held` and `declined`. Tests: `holding_and_declining_a_work_thread_message_leave_the_tree_revision_alone` (rev unchanged, a record publish from the earlier read passes, `held` equal after `rebuild`), seen failing first; `a_held_message_on_a_record_thread_keeps_the_record_kinds`, which pins the old behaviour. Cost if wrong: a reader of the events that expects only `held` misses a work hold; nothing outside the store reads the kinds.
- I2, documentation only (`README.md`, "Sessions that report"): the server takes the end only from the first Claude Code session to report usage, or from any while none has; a nested `claude` run that stops or ends before the outer session first stops becomes that session, and its end ends the lodge session, after which the outer session's reports are refused unseen; if `/clear` gives a new session ID, that ID's end is refused and the session stays live with a valid token; a session left live is ended with `lodge session end --session SESSION`. The binding is unchanged.
- M12: `artefact get -h` names both refusals (an existing `--out` file, a terminal standard output); test in `ts/tests/cli/grammar-artefacts.test.ts`; I wrote it first but ran it only after the change, so I ran it again on the old help, where it fails.

### Minors left, each with why
- M2: refusing `\p{Cf}` in titles, steps, statuses, agents, model names, labels, and actor text would refuse ZWJ and ZWNJ, which Persian and Indic names and emoji sequences need; which characters to refuse is a design choice, and `actorText` is shared with the records the Python lodge compares.
- M3, M4, M5, M6, M8, M9, M10: settled in the review or a design call for the author.
- M7: the help would name a page action that does not exist until build step 3; wording for the author.
- M11: what the guide teaches within its 60 lines is a content choice.
- M13: an interface change, which needs a look at the page in light and dark, and the interface is build step 3.
- M14: listing the problem needs a new field in the `session-messages` answer; an API shape choice.
