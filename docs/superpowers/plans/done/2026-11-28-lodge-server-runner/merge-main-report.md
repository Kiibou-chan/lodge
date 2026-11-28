# Step 4 branch: merge of `origin/main` (build step 2) into `server-runner`

Model: Claude Opus 5.5 (integrator, merge judgement), no subagents.
Worktree `server-runner`, branch head before the merge b6f94da, `origin/main` 30e5cea, merge base 96c58f8.

## Conflicts and resolutions

`git merge origin/main` stopped on seven files; everything else merged without conflict.

- `ts/src/api/person.ts`: both imports kept (`isMachineOperation`, `machineOperation` from step 4; `settingsFor` from step 2).
  The body had merged cleanly: machine operations dispatch before `Args`, and step 2's `token-issue` membership check through `settingsFor` stays.
- `ts/src/api/tokens.ts`: both helpers kept, step 4's `checkLabel` and step 2's `newSecret`; `issueToken` calls `checkLabel(label)` then `newSecret(options)`.
  Step 2 kept the label rule inline with the same regex (`[\p{Cc}\p{Zl}\p{Zp}]`, 1 to 80 characters), so `checkLabel` is that one rule extracted, not a second rule.
- `ts/src/app/index.ts`: union.
  Step 4's `PROJECT_NAME` re-export from `#core` (step 4 moved `project-name.ts` to core) and its `Machine`, `MachineKeys` types; step 2's artefact, brief, run-model, runs, session-questions, and session-rules exports; step 4's `runner-hub.ts` types placed between `run-model.ts` and `runs.ts` in module order.
- `ts/src/store/accounts.ts`: union.
  Step 2's `issueTokenIn`, `revokeTokenIn` (cascade revoke over `mintedBy`), and `tokenLiveIn` first, then step 4's `AccountTable` widened with `machine_codes` and `machines`, `StoredMachine`, and `split`.
  Step 2's one-line `AccountTable` dropped in favour of step 4's wider one.
  The class merged cleanly: step 2's `issueToken`, `token`, and `revokeToken` through the helpers, step 4's machine methods after them (254 lines).
- `ts/src/store/schema.ts`: step 2's migrations 6, 7, and 8 (`runs` with `tasks.session`, `artefacts`, `work_threads.writers`) first, step 4's machine migration after them as migration 9.
  The `Tables` interface had merged cleanly with both sides' tables.
- `ts/tests/app/front-door.test.ts`: union of the `extras` set, step 2's names then step 4's runner-hub names.
- `ts/tests/store/database.test.ts`: the pins move to 9 (see "Migration renumbering").

## Migration renumbering

`main` holds migrations 1 to 8; step 4's only migration so far (`machine_codes`, `machines`, built as 6 in slice M) is now migration 9, the last entry of `MIGRATIONS` in `ts/src/store/schema.ts`.
Pins in `ts/tests/store/database.test.ts`: `schema_is_created_once` and `checkMigration` expect `user_version` 9; `newer_schema_is_refused` writes schema 10 (it wrote 9, which would now be this lodge's own) and expects "has schema 10, newer than this lodge's 9".
`checkMigration` also checks that `machine_codes` and `machines` exist and are empty after migrating from schema 1 and 2, beside the five account tables it already checked.
Step 2's `migration_8_names_no_session_for_the_messages_written_before_it` builds a schema-7 database by opening a current one and undoing migration 8 (`drop column writers`, `user_version=7`).
With migration 9 after it, reopening re-ran 9 on tables that already existed (`SQLiteError: table machine_codes already exists`, gate 1); the test now also drops `machine_codes` and `machines` before setting 7, so the database it builds is schema 7 again.
The migrations themselves stay as they are (no `if not exists`), since a migration running twice is a bug the pin should keep catching.

## Joins

One implementation per job, checked against step 2 for each kind the dispatch named:

- Label check: step 2's `issueToken` (`ts/src/api/tokens.ts`) now calls step 4's `checkLabel`, the same rule step 2 kept inline, so tokens and machine codes share one label rule. No behaviour change; covered by the existing token and machine tests.
- Text cleaner: step 4 built none. Step 2's `hasHidden`, `oneLine`, and `suppliedLines` (`ts/src/core/text.ts:44-58`) and step 4's `base32` (same file, end) sit side by side; `base32` encodes, it does not clean.
- Token check: step 4 has no token check of its own; its only change to `authenticate` (`ts/src/api/auth.ts`) refuses a `lodgem_` bearer before step 2's `tokenFor` lookup, and step 2's session actor and `projectTokenOf` follow unchanged.
- Membership: step 4's machine operations are person-only and server-wide (a machine belongs to `setup.person`), so they need no `settingsFor`; step 2's `settingsFor` gates `token-issue` and every project operation as before.
- IDs: `mintId` takes step 4's `m` beside step 2's `k`, `a`, `r` (one function, `ts/src/core/ids.ts`); `isMachineId` sits beside step 2's `isWorkItemId` in `ts/src/core/work-items.ts`.
- `WORK_ITEM_EVENTS`: step 4's machine events are server-level account events (project `""`, `applyAccountEvent`), not work-item events, so the head seam is unchanged; `rebuild`'s list holds both sides' tables.
- `mayStart`, `ownTask`, `AgentToken.mintedBy`, and the cascade revoke: step 4 so far (waves 0, P, M) defines none of them, so step 2's stand alone.

No join needed new behaviour, so no join test was written.

## Gate

Under the heavy lock, `sh scripts/check.sh` in the worktree, one job at a time.

- Gate 1 (log kept outside the repository): exit 1.
  Python half clean (ruff format, ruff, mypy, vulture, pytest, `lodge check --gate`); biome, tsc, depcruise, and knip clean; `bun test` 2810 pass, 1 fail, `migration_8_names_no_session_for_the_messages_written_before_it` (`table machine_codes already exists`), fixed as under "Migration renumbering".
- Gate 2 (log kept outside the repository): exit 0.
  ruff format (841 files) and ruff clean, mypy clean (195 files), pytest 1399 passed, `lodge check --gate` ok; biome 0 errors and 0 warnings (190 infos), tsc clean, depcruise 0 violations (481 modules), knip clean; `bun test` 2811 pass, 0 fail across 253 files; differential 0 differences (625 records, 637 rewritten files), its integration test 1 pass.
  The load-sensitive tests (`challenge-limit`, the `binary.test.ts` compile hook, the passkeys sign-in flood, `repository_has_no_violations`) all passed inside the full run, so no rerun alone was needed.
- No stray `ts/.*.bun-build` files; no proof server started.

## Commit

86227aa, parents b6f94da (`server-runner`) and 30e5cea (`origin/main`), pushed to `origin/server-runner`.
The seven resolved files were staged by explicit path; a merge commit takes the whole index, so `git commit` ran without paths.

## Open

- The step 4 plan's M2-3 (`../2026-11-28-lodge-server-runner.md:73`) still says migrations 4 and 5 are the last and the pins stand at 5; on this branch they stand at 9, so waves L, R, S, and G append migrations 10 onwards and move the three pins (`ts/tests/store/database.test.ts:47`, `:53` and `:57`, `:207`), and the migration 8 test (`:246`) must also drop whatever tables those migrations create when it rewinds to schema 7.
  The plan lives on the plans branch, not in this worktree; a plan edit is the coordinator's.
- The wave 2 preflight (plan section 9, `:1070`) can now run against this branch: step 2's `mayStart` and `ownTask` are in `ts/src/app/session-rules.ts`, `startRun`'s and `endRun`'s real names in `ts/src/app/runs.ts`, and `PROJECT_NAME` in `ts/src/core/project-name.ts`.

## Also seen

- `ts/src/api/tokens.ts:14` (`checkLabel`): the label rule refuses `\p{Cc}`, `\p{Zl}`, `\p{Zp}` only, while step 2's `HIDDEN` (`ts/src/core/text.ts:47`) also counts `\p{Cf}` and the variation selectors as hidden; a token or machine label may hold a zero-width or bidirectional control character. The page prints labels as text nodes and step 2's CLI prints supplied text through `oneLine`, so nothing is acted on today, but `checkLabel` could reuse `hasHidden` for one notion of hidden text (a behaviour change, test-first, not a merge join).
- `ts/knip.json:2`: the entry `tests/fixtures/*.ts` (added in step 4 wave 0) matches no file, and knip prints a configuration hint for it on every run; harmless until a fixture lands there.
- `ts/src/store/account-events.ts`: `setup-code-spent` and `machine-code-spent` delete the spent row and then the whole table, the first delete redundant (already in the M report).
- biome prints 190 `useLiteralKeys` infos (`args["x"]` style) across `src/api` and `src/cli`, up from about 75 at wave 0, because step 2's code uses the same style; infos, not warnings, so the gate passes.
- `ts/src/app/index.ts:1` re-exports `PROJECT_NAME` from `#core`; `ts/src/api/tokens.ts:1` and `ts/src/store/projects.ts:8` still take it from `#app`, so both paths are live (one definition, two import routes), as wave 0 chose.
