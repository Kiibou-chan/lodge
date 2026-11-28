# Step 4, wave 2: merge of slices G, S, R, and L into `server-runner`

Model: Claude Opus 5.5 (integrator, merge judgement), no subagents.
Worktree `server-runner`, base 86227aa.
Merged in order: `server-runner-g` 834696c, `server-runner-s` 1dafed5, `server-runner-r` d2fc32b, `server-runner-l` 69fb6ec.

## Progress

- Reports, reviews, plan sections 7 and 8, and the step 2 merge report read.
- Merge G: 3dc4ba4, no conflict.
- Merge S: 0d8fb78, conflicts in five files, resolved as below.
- Merge R: 612fb1b, one conflict (`ts/src/main.ts`).
- Merge L: 4b52843, one conflict (`ts/src/runner/index.ts`).
- Temporary folders: a81692f (see below).
All four pushed to `origin/server-runner`.

## Conflicts and resolutions

- G (3dc4ba4): merged cleanly onto 86227aa.
- S (0d8fb78):
  - `ts/src/store/events.ts`: union; imports of `placement-events.ts` (G) and `start-item-events.ts` (S); in `WORK_ITEM_EVENTS` G's `PLACEMENT_EVENTS` and `STARTS_SETTING`, then S's `START_ITEM_EVENTS`; `rebuild` deletes `placements`, `starts_settings`, then `start_items`.
  - `ts/src/store/schema.ts`: `Tables` holds G's `placements` and `starts_settings` and S's `start_items`; `MIGRATIONS` holds G's as 10 and S's as 11.
  - `ts/src/store/index.ts`: both exports, `SqliteStartItems` before `SqliteStartsSettings` (module order).
  - `ts/tests/app/front-door.test.ts`: `extras` holds G's names, then S's.
  - `ts/tests/store/database.test.ts`: see "Migration numbers".
  - `ts/src/app/index.ts` merged without a conflict marker but with G's `export * from "./start-rules.ts"` before S's `start-items.ts` block; Biome's `organizeImports` refused the order, so Biome's own fix put `start-items.ts` first.
- R (612fb1b): `ts/src/main.ts`: R's shape (the `runner` branch before `server`, the server branch reindented), with S's `startItems: new SqliteStartItems(database, clock)` added to the server's options after `runs`; both sides' imports had merged.
- L (4b52843): `ts/src/runner/index.ts`: union of R's exports (`command.ts`, `config.ts`, `config-file.ts`) and L's (`agent-claude.ts`, `agents.ts`, `lines.ts`, `local-agent.ts`, `spawn.ts`, `stream-json.ts`), sorted by Biome.

## Migration numbers

- 1 to 9 as before; 10 is G's (`placements`, `starts_settings`); 11 is S's (`start_items`). R and L add none.
- Pins in `ts/tests/store/database.test.ts`: `schema_is_created_once` and `checkMigration` expect `user_version` 11; `newer_schema_is_refused` writes 12 and expects "has schema 12, newer than this lodge's 11".
- `checkMigration` checks `placements`, `starts_settings`, and `start_items` empty after migrating from schemas 1 and 2.
- `migration_8_names_no_session_for_the_messages_written_before_it` drops `machine_codes`, `machines`, `placements`, `starts_settings`, and `start_items` before setting 7.

## Joins

- `mayStart`: G's fix round renamed step 2's function to `mayRecordSession`; `git grep -n 'mayStart\b' -- ts/src ts/tests` finds nothing after all four merges, so S, R, and L used neither name.
  No launch decision exists yet outside `startRules`; H1 is its first caller.
- Actor for lodge's own events: G's placement events are written as `"server"` (`ts/src/store/placements.ts:56`) and a `starts` change under the setting actor (`actorText(actor)`, G's M-6), S's start items through `ACTOR = "server"` (`ts/src/store/start-item-events.ts:11`), as `accounts.ts:28` does; no store or app module writes the actor `lodge` (`git grep -n '"lodge"' -- ts/src/store ts/src/app` finds only `export-rules.ts:31`, a path segment).
- `Object.hasOwn` for config lookups by a supplied key: the only one in the merged tree is R's `add-project` (`ts/src/runner/command.ts:56`); `parseConfig` builds null-prototype `projects` and `agents`.
  Lookups by an agent kind (`MODES[kind]` in `core/runner-modes.ts:9`, `runner/config.ts:74`, `core/runner-messages.ts:103`; `m.agents[agent]` in `app/start-rules.ts:52`) index plain objects by a typed `AgentKind`; each reader is safe only if the kind passed P's `isAgent` (`Object.hasOwn(MODES, …)`, `core/runner-messages.ts:99`) or S's `startFields` (`app/start-items.ts:41`) first.
- `bunSpawner`'s required `isFolder` option (L): left for D, as the dispatch says (see the wave 3 list).
- `StartWaitReason`: still off the `#app` front door; knip needs nothing now, so it is left for H1.
- No join changed behaviour, so no join test was written.

## Checks after each merge

Before each merge commit: the test files either side touched (G and S: 11 files plus `tests/store` and `tests/store/task-seams.test.ts`, 289 pass; R: its 8 unit files plus `tests/e2e/cleanup.test.ts` and `tests/e2e/runner-help.test.ts`, 146 pass; L: its 5 files plus `tests/runner` and `tests/structure`, 478 pass), then Biome, `tsc`, depcruise, and knip, all clean.
R's 35 edited e2e files ran in the full runs below, not on their own.

## Temporary folders left by tests (a81692f)

Cause, measured with a probe of three test files importing one helper (`bun test`, Bun 1.3.14): a hook the helper registers while it loads ran for the first file only; a hook registered inside a helper function that each test file calls ran for all three.
So every module-level `afterEach` or `afterAll` in a helper cleans up for one test file per process and leaks for the rest.

Where each prefix was made, and the fix:
- `lodge-structure-`: `tests/structure/plant.ts` (module-level `afterAll`), reached by the 8 structure test files and `tests/parity.test.ts`.
  `plant` now makes one folder per test file and a numbered subfolder per plant inside it; `removePlanted` removes that folder, and each of the 9 files registers `afterAll(removePlanted)`.
  A subfolder per case keeps each case's tree distinct (no path is reused, so no resolver or cruise cache sees a stale tree), and at most one folder per file is left even when a run is killed.
- `lodge-git-test-`: `tests/git/repos.ts` (module-level `afterEach`), reached by 10 test files directly or through `tests/git/zero-two.ts`; `removeTemporaryFolders` exported, each file registers `afterEach(removeTemporaryFolders)`.
- `lodge-hook-command-`: `tests/hook/repository.ts` (module-level `afterEach`); `removeHookProjects` exported, the 3 hook test files register `afterEach(removeHookProjects)`.
  The same helper called `isolateGit()` while it loaded, so only the first of the 3 hook test files ran git under the empty `GIT_CONFIG_GLOBAL` and `GIT_CONFIG_NOSYSTEM=1`; the other two ran `git init` and `git add` under the machine's own git configuration (against `CLAUDE.md`'s hard rule).
  Each of the 3 files now calls `isolateGit()` itself.
- `lodge-e2e-`: R's fix covered `tests/e2e/`, but 7 cli test files reach `tests/e2e/project.ts` directly or through `tests/cli/client-support.ts` (`artefact-get`, `client`, `client-output`, `lodge-server`, `session-output`, `task-output`, `wire`), and so does `tests/app/thread-fix-paths.test.ts`; each now registers `afterAll(cleanupProjects)`.
- `thread-outcome-`: `tests/app/thread-fix-paths.test.ts` made a folder per case with no removal; it now removes them in `afterEach`.

The guard, `tests/cleanup.test.ts`, replaces R's `tests/e2e/cleanup.test.ts`, whose one case (every e2e file reaching `project.ts` registers `afterAll(cleanupProjects)`) is the third case below, widened to every test file and to imports through other helpers:
1. `every_test_helper_that_makes_a_folder_is_listed_with_its_clean_up`: the helpers under `tests/` calling `mkdtemp` are exactly the keys of `CLEANUPS`, and each named clean-up is exported; a new helper that makes folders fails until it is listed.
2. `no_helper_that_makes_folders_registers_a_hook_while_it_loads`: no listed helper has a top-level call of a hook or of a helper function that registers one (`isolateGit`, `trackChildren`, `agentWorld`, found by reading the helpers).
3. `every_test_file_registers_the_clean_up_of_each_helper_it_reaches`: through relative imports, transitively.
4. `every_test_file_that_makes_a_temporary_folder_removes_it`: a test file calling `mkdtemp` under `tmpdir()` also calls `rm` or `rmSync` and has an `after` hook or a `finally`.

Failing first, on the merged tree before the fix: case 1 listed the three missing exports, case 2 listed `tests/git/repos.ts`, `tests/hook/repository.ts`, and `tests/structure/plant.ts`, case 3 listed 30 test files, case 4 listed `tests/app/thread-fix-paths.test.ts` (0 pass, 4 fail).
The 30 changed test files and the guard then ran under a fresh `TMPDIR`: 499 pass, 0 fail, 0 entries left in that `TMPDIR`.

Counts, one full `bun test` each, under the heavy lock, one run at a time:

| Tree | `TMPDIR` | Result | Folders left | `bun test` time |
| --- | --- | --- | --- | --- |
| 4b52843 (merged, before the fix) | fresh, empty | 3126 pass, 0 fail, 274 files | 468 (329 `lodge-structure-`, 95 `lodge-git-test-`, 21 `lodge-hook-command-`, 21 `lodge-e2e-`, 2 `thread-outcome-`) | 26.35 s |
| a81692f (after the fix) | `/tmp` | 3129 pass, 0 fail, 274 files | `/tmp/lodge-*` 8817 before, 8817 after: difference 0 | 28.18 s |
| a81692f (after the fix) | fresh, empty | 3129 pass, 0 fail, 274 files | 0 | 27.50 s |

The 8817 folders already in `/tmp` are earlier runs' leftovers; they were not removed here, since some may belong to runs on other branches.
The proof uses a fresh `TMPDIR` because `os.tmpdir()` honours it, so every folder a test makes lands there and the count is not blurred by other jobs writing `/tmp/lodge-*` at the same time.

Wall time: one folder per structure test file did not make the suite measurably faster.
The 9 structure files alone took 1.55 s before and 1.82 s after (272 tests each), and the full run 26.35 s before against 27.50 s and 28.18 s after; single runs on a shared machine, so the differences are within run-to-run noise and the fix costs nothing measurable either way.

## Gate

`flock heavy.lock sh scripts/check.sh` at a81692f, bounded by `timeout 3600` and a `MemoryMax=2G` user scope: exit 0, 103 s of wall time from start to end (lock wait included; no other heavy job held it).
- Python half: formatter and linter clean (841 files formatted, "All checks passed!"), mypy "no issues found in 195 source files", pytest 1399 passed in 54.25 s.
- TS half: Biome clean with `--error-on-warnings` (214 infos, no warnings), `tsc` clean, depcruise "no dependency violations found (534 modules, 2057 dependencies cruised)", knip clean, `bun test` 3129 pass, 0 fail, 274 files, 29.33 s.
- Differential: 625 records, 12 areas, 172 queries, 637 rewritten files, **0 differences**; its own test 1 pass.
- The four load-sensitive tests (`tests/api/challenge-limit.test.ts`, the compile hook in `tests/e2e/binary.test.ts`, the sign-in flood in `tests/api/passkeys.test.ts`, `repository_has_no_violations`) passed inside the gate, so none needed a rerun alone.
- No rule or baseline file changed across the four merges and the fix: `git diff 86227aa..a81692f` on `.dependency-cruiser.cjs`, the knip and Biome configs, and `tests/structure/table.ts` is empty.

Times: `bun test` alone 26.35 s to 29.33 s over the four full runs here; the whole `check.sh` 103 s, of which pytest is 54 s.

Ten slowest test files, from the junit report of the fresh-`TMPDIR` run at a81692f (Bun's suite time, which leaves out `beforeAll` hooks: `tests/e2e/binary.test.ts` shows 0.15 s although its hook compiles the binary):

| s | File |
| --- | --- |
| 3.69 | `tests/api/challenge-limit.test.ts` |
| 2.32 | `tests/e2e/hook-reports.test.ts` |
| 1.92 | `tests/hook/entrypoint.test.ts` |
| 1.07 | `tests/api/round-trip-script.test.ts` |
| 0.88 | `tests/structure/repository.test.ts` |
| 0.86 | `tests/store/wal.test.ts` |
| 0.77 | `tests/api/import.test.ts` |
| 0.59 | `tests/git/export.test.ts` |
| 0.50 | `tests/runner/spawn.test.ts` |
| 0.38 | `tests/core/runner-message-bounds.test.ts` |

## What wave 3 must know about the interfaces as they now are

- **H1, the launch rule is `startRules(context, project)` (`ts/src/app/start-rules.ts`), never `mayStart`.** Step 2's recording check is `mayRecordSession` (`ts/src/app/session-rules.ts:17`), which gates `lodge session start` only; the plan's section 8 still says `mayStart (G)` in `launch` and `acceptStart` and should be read as `startRules`. `DispatchDeps.rules` is `(project) => MayStart`, built from `StartContext { placements, tasks: Pick<Tasks, "creator">, starts: StartsSettings, online }`.
- **H1, the limits are per chain, not per task.** `Placements.counts(project, session)` answers `{ top, live, total }` of the chain of the *starting* session (top = its depth-0 placement); `startRules` already refuses at 4 live and 10 total placements. The open `start` items toward the 10 (plan call 8, `recheck2` m-d) are H1's to add; `StartItems.byStarter(project, starter)` answers open items only.
- **H1, a person's start is `hold: true` when she is not the task's assignee, and on an unassigned task (no machine).** A session's cloud start is always held; an unknown stored `starts` value holds.
- **H1, `StartItem` carries `person`** (the assignee when written); `wait(project, StartRequest)` refuses a task with no assignee (Conflict); `close(project, id, how, by?)` writes `by` as the actor, else `server`; `acceptStart` authorises on `item.person` the way `answerStart` does (`ts/src/app/start-items.ts`), not by a second check.
- **H1, `StartWaitReason` is off the `#app` front door** (knip); `LaunchAnswer` names it, so H1 adds it back with its first outside reader.
- **H1, `StartsSettings.set(project, value, actor)` takes the actor.** Placement events are written as `server`; `place` refuses a session with no run (NotFound) or placed twice (Conflict), so the run is recorded before the placement.
- **H1 and O, migrations stand at 11** (10 placements and starts settings, 11 start items); the next slice adding one appends 12, moves the pins in `ts/tests/store/database.test.ts` to 12 and 13, and adds its tables to the drops in `migration_8_names_no_session_for_the_messages_written_before_it` and to `checkMigration`'s empty-table list.
- **H1, H2, and D, every lookup by an agent kind indexes a plain object** (`MODES[kind]`, `OnlineMachine.agents[agent]`, `LOCAL_AGENTS[kind]`); the kind must have passed P's `isAgent` (`Object.hasOwn(MODES, …)`, `ts/src/core/runner-messages.ts:99`) or S's `startFields` first, and `LOCAL_AGENTS` (`ts/src/runner/agents.ts:7`) has no `cloud` key, so D checks `Object.hasOwn(LOCAL_AGENTS, kind)` before calling it.
- **D, config lookups by a supplied key use `Object.hasOwn`**: `Object.hasOwn(config.projects, name) ? config.projects[name] : undefined`, and the same for `config.agents`; a `RunnerConfig` from `parseConfig` has null-prototype maps, but one built or spread anywhere else (tests included) does not.
- **D, `bunSpawner(timers, log, { isFolder, lineLimit?, kill? })` requires `isFolder`** (`ts/src/runner/spawn.ts:147-154`); it refuses a missing working folder with its own sentence before spawning. Two identical `isFolder` exist: `#git`'s (`ts/src/git/paths.ts:40`) and R's `#runner` one (`ts/src/runner/config-file.ts:103`); the runner may not import `#git` (`tests/structure/table.ts`), so D wires `#runner`'s, or `main` passes `#git`'s into both `RunnerIo` and D's deps and R's copy goes (see "Open").
- **D, refusals before spawning are a thrown `Refused(reason)`** (`ts/src/runner/local-agent.ts`), with `mode-off` and `agent-off`; a plain `Error` from the spawner (missing folder, missing executable) has no `Refusal` code in `REFUSALS` (`ts/src/core/runner-messages.ts`), so D or P maps it.
- **D, `LocalStart` needs `configFolder` (`dirname(configPath(env, home))`) and `claudeFolder` (absolute, from `HOME`)**; `sessionEnv` drops every `LODGE_` variable and `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, and `CLAUDECODE`, but passes `CLAUDE_CONFIG_DIR` (L's I-3, the author's).
- **D, `Child.exited` answers `null` for a signalled child**, and promises SIGTERM sent to the rest of the group, not the group gone; `stop()` waits for the group to be empty or SIGKILLed.
- **D, `parseConfig` accepts Codex `workspace-write`**, which call 15 refuses until K4; D (or X) refuses it at start.
- **X, `LocalAgent` is not yet exported from `#runner`**; X or D adds it with its first outside reader. `--disallowedTools` is variadic and last in Claude Code's argument list; nothing may be appended after it.
- **X, a fake agent never mixes `process.stdout` and `Bun.stdout`** (header of `ts/tests/fixtures/fake-claude.ts`); `tests/runner/memory-child.ts`, `agent-world.ts`, and `fake-timers.ts` are reusable.
- **Every wave 3 test helper that makes a temporary folder is listed in `CLEANUPS` (`ts/tests/cleanup.test.ts`) with an exported clean-up, and registers no hook while it loads**; the guard fails otherwise.
- **The runner command reads the machine code from standard input** (`lodge runner register <server-url>`); `serverUrl` (`#core`) answers the origin and is the one URL rule for `.lodge.toml` and `runner.json`, so D's folder check compares two `serverUrl` results.

## Open

- **Two `isFolder` functions** (`ts/src/git/paths.ts:40`, `ts/src/runner/config-file.ts:103`), byte for byte the same; R added the second, since the runner may import only `#app` and `#core` (`ts/tests/structure/table.ts`) and core does no I/O.
  Ruling: left as it is at this merge, since folding it changes `RunnerIo`'s shape and R's tests, which is not a join of two wave 2 slices; the one-implementation fix is `main` passing `#git`'s `isFolder` through `RunnerIo` and D's deps, or an allowed `runner → git` edge, the author's call (`CLAUDE.md`, "Structure checks"). Cost if wrong: the two copies drift apart (for example one refusing links, `r-review.md:144`) and D wires the other one.
- `StartWaitReason` back on `#app`: H1.
- `bunSpawner`'s `isFolder`: D.
- The plan's section 8 still names `mayStart` for the launch rule and `counts(project, root)`; the plan lives on the plans branch, so the correction is the coordinator's.

## Also seen

- `ts/tests/store/support.ts` registers a module-level `afterEach` that closes the in-memory databases its helpers open; about 20 test files import it, and by the hook scoping above only the first file's databases are closed. No folder leaks (in-memory), so the guard's rule 2 covers only the helpers in `CLEANUPS`; the same fix (an exported close each file registers) applies if open handles ever matter.
- Biome now reports 214 infos (190 at the base of this step); all are `useLiteralKeys` style infos in tests and fail no check.
- knip's earlier hint about the fixtures folder is gone, since L added fixtures it reads.
- The 3 hook test files ran `git` under the machine's own configuration for every file after the first (see the temporary-folder section); fixed in a81692f, and worth checking in any older branch that copied `tests/hook/repository.ts`.
- The plan's section 8 still names `mayStart` and `counts(project, root)` (see "Open").
- `/tmp` holds 8817 `lodge-*` folders from earlier runs; nothing here removed them.
