# Slice B review (sessions that report)

Model: Claude Opus 5.5 (claude-opus-5-5), one agent, no subagents, read-only on the worktree.
Diff `96c58f8..8ac1d62`, worktree `server-tasks-b`; paths below are under `ts/`.
A scratch copy (`git archive 8ac1d62`, `node_modules` symlinked), scratch tests in a scratch file `review.test.ts`.

Counts: Blocking 0, Important 1, Minor 5.

## Gate

`sh scripts/check-ts.sh` on 8ac1d62: biome, tsc, depcruise ("no dependency violations found", 425 modules), and knip clean; bun test 2409 pass, 2 fail.
- `tests/api/challenge-limit.test.ts`: the known 5000 ms timeout.
- `tests/e2e/binary.test.ts`: its `beforeAll` (the `bun build --compile`) timed out at 5000 ms on the loaded machine; alone in the scratch copy with `--timeout 120000` it passes (2 pass).
  The killed compile left `ts/.18ec2febe1beeff7-00000000.bun-build` (93 MB, untracked) in the worktree; I did not delete it, the worktree being read-only for me; it must not be committed.

## Blocking

None.

## Important

### I1. A session token writes work-item threads on any task and any session of its project

- Where: `src/app/work-threads.ts:36-42` (`subjectOf`) and `src/app/lodge.ts:77` (`ask`), plus `reply` and `close` on an existing work-item thread; none consults `ownTask` or the session.
  `src/store/sqlite-store.ts:43-45` (this slice) makes `r-` IDs valid subjects, so the reach includes other sessions.
- What is wrong: call 10 limits a session token's work-item writes to "its own task, children it creates under that task, and its own session", and call 9 classes work-item threads as work-item events.
  Brief item 1 asks for `ownTask` on every work-item write that needs it; thread writes are the one kind of work-item write left open, and they are reachable now because session tokens exist from this slice on.
- Failing input (scratch test `a_session_token_asks_on_another_tasks_thread`): session `s` on `k-A`, session `t` on `k-B`; with `s`'s token, `ask { ref: k-B, raises: "doubt", ... }` answers 200 `outcome: published`, and `ask { ref: <t's r- ID>, ... }` answers 200 too.
  Expected: 403 for both.
- Smallest fix: in `subjectOf` (or `Lodge.ask`, with the same check reached by `reply` and `close` through the thread's `about`), when the actor is an agent with a session, refuse a `k-` subject unless `ownTask(actor, task)` holds (the port's `workItem` would have to answer `parent`, or the check reads the task through `Tasks`), and refuse an `r-` subject unless it is the session's own ID; `a-` waits for slice C, which calls `ownTask` on the artefact's task.
  Tests: one API test per verb (ask, reply, close) on another task and on another session, refused; one on its own task, accepted.
  If the coordinator would rather slice E own this (E builds session questions), E's brief has to say so, since nothing in B's report flags the gap.

## Minor

### M1. `mayStart`'s answer is restated outside it

- Where: `src/app/runs.ts:47` (message "only a person starts a session in this version of lodge"), `src/cli/grammar-sessions.ts:20` ("a person starts one") and `:25` ("a person's act").
- What is wrong: `mayStart` itself is in one place and pure (`src/app/session-rules.ts:11-13`) and nothing else decides permission, but the refusal text and the help text encode its current answer; under the coordinator's ruling they become false.
- Smallest fix: a message naming the refused case, not the rule ("a session token may not start a session"); help text "record a session of AGENT on TASK and print its token once".
  The whole change for the ruling is under brief item 3 below.

### M2. The migration count is pinned, against slice B's Done line

- Where: `tests/store/database.test.ts:47`, `:57`, `:207` (5 changed to 6).
- What is wrong: the plan's Done for B ends "no migration count is pinned"; the builder kept the literal and moved it, so C's merge conflicts on the same three lines (the builder's report says so).
- Smallest fix: read the expected version from a fresh database (`openDatabase(":memory:")`, then `pragma user_version`) and compare with that; match the "newer than this lodge's N" message with a pattern for N.

### M3. A record or thread event made by a session does not name the session

- Where: `src/store/tasks.ts:19-23` (`eventBody`) is applied only at `src/store/tasks.ts:71` and `src/store/runs.ts:62`.
- What is wrong: call 11 says "the session ID is in the event body" without limiting it to task and run events; with `actorText` unchanged ("agent"), a record or thread written by a session token cannot be told in the log from one written by the project token.
  The builder made this a call (report, call 3) and named its cost; recorded here so the coordinator rules on it rather than inheriting it.
- Smallest fix: if the ruling is "every event", pass `eventBody` through `SqliteStore`'s writers (record publish, work-thread events); otherwise record the narrower reading in the plan.

### M4. `ownTask` admits children of the session's task that others created

- Where: `src/app/session-rules.ts:6-9`.
- What is wrong: call 10 says "children it creates under that task"; `ownTask` answers yes for any child of the session's task, whoever made it (builder's call 2).
  Low risk in this step, since such a child is under the session's own task, but C, D, and E inherit the wider reading through `ownTask`.
- Smallest fix: keep it and amend call 10's wording, or match on the creating session (the `created` event body already carries `session`; the projection would have to keep it).

### M5. Concurrency and full-lifecycle replay hold but are only partly tested

- Where: `tests/api/sessions.test.ts` `sixty_heartbeats_in_a_minute_leave_one_event` (sequential calls); `tests/store/runs.test.ts` `rebuild_replays_runs_and_their_tokens` (status and heartbeat only; no steps, usage, end, or session-made task).
- What is wrong: brief item 2 asks for at most one heartbeat event a minute under concurrent calls and for `rebuild` equal to live state; both hold, but no checked-in test would catch a regression in either.
  Scratch evidence: `concurrent_heartbeats_leave_one_event` (60 heartbeats under `Promise.all`, all 200, one `run-reported` event; serialised by Kysely's single SQLite connection) and `rebuild_equals_live_over_a_full_lifecycle` (two sessions; steps, status, heartbeat, usage replaced per Claude Code session and with a null one, a session-made child task, an end with revocation, a project-token report; `runs`, `tasks`, `tokens`, and `heads` rows equal before and after `rebuild`) both pass.
- Smallest fix: check in those two tests.

## Brief item 1: authority

- Another task: refused for task writes (`src/app/tasks.ts:43-55`), tested in API and e2e; not refused for thread writes (I1).
- Another project: refused by the existing project check (`src/api/auth.ts:21-22`); its test is a guard that passes without this slice's code, which is right for a guard.
- Another session: refused in `ProjectRuns.report` (`src/app/runs.ts:57-61`) before any lookup, so a session token cannot probe session IDs by "not found" against "forbidden".
- After end: end and revocation are one transaction (`src/store/runs.ts:88-100`); the token is then unknown to `tokenFor` (401), tested.
- A project token naming a session: accepted on a live session, 409 on an ended one, tested; as call 10.
- `ownTask`: on every task write (`ProjectTasks.record` covers create, assign, step, built-from, done, reopen); not on thread writes (I1).
- Token issue and revoke by a session token: refused, both being person operations (`src/api/person.ts:34-35`); tested for issue.
- Shown once, stored hashed: the secret never reaches the store (`src/app/runs.ts:52-56` passes `{ token, hash }`); `token-issued` holds the hash (`src/store/accounts.ts:16-27`); `session-show`, `session-list`, and `tokens` hold no secret, tested; the API logs no response body.
- Timing and enumeration: `tokenFor` (`src/store/accounts.ts:144-148`, unchanged) compares SHA-256 hashes with `===` over a full scan; the compared value is the hash of a 256-bit secret, so no useful timing signal; session lookup is reached only by an authenticated actor of the project, who may list every session anyway.

## Brief item 2: events

- Kinds: exactly `run-started`, `run-reported`, `run-ended` (`src/store/run-events.ts:7-10`), each an entry of `WORK_ITEM_EVENTS` (`src/store/events.ts:46-51`), which returns at `:72` before the `heads.rev` update at `:124`.
- `heads.rev`: unchanged by reports (`reports_are_run_reported_events_that_leave_the_head_alone`), and equal after `rebuild` in the scratch test.
  The start also appends `token-issued` under project `""`, which moves no head, as before.
- `rebuild` equal to live: holds (M5 scratch test); `rebuild` clears `runs` (`src/store/events.ts:143`).
- Heartbeat: dropped inside the write transaction (`src/store/runs.ts:94-95`) against the app's clock; the wire takes no time from the caller; holds under concurrency (M5).

## Brief item 3: `mayStart` against the coordinator's ruling

What must change:
1. `src/app/session-rules.ts:12`: `return actor.kind === "person" || actor.session === null;`, and its comment.
2. `src/app/runs.ts:47`: the refusal text (M1).
3. `src/cli/grammar-sessions.ts:20`, `:25`: the help text (M1), and the `TOP_HELP` line if the summary changes.
4. The four tests that pin the old rule, each flipped: `tests/app/runs.test.ts` `may_start_answers_a_person_only_in_this_step` and `an_agent_or_a_session_may_not_start_a_session_in_this_step`; `tests/api/sessions.test.ts` `an_agent_token_and_a_session_token_may_not_start_a_session`; `tests/e2e/sessions.test.ts` `a_project_token_may_not_start_a_session`.
   With the one-line change in the scratch copy exactly these four fail and the other 31 session tests pass; a project token's start answers 200 with `by: "agent"`, its session token reports (200), and that session token's own start is still 403.

What becomes reachable that no test covers:
- A project token's start through the API and through `lodge session start` end to end (the CLI's start output is covered only against a fake call, `tests/cli/session-output.test.ts:58`).
  Under the builder's rule `lodge session start` can never succeed, since the CLI sends only `LODGE_TOKEN` and the person signs in by cookie; the ruling is what makes the plan's command usable at all.
- A session token outlives the revocation of the project token that started it: `AgentToken` records no minter, and `tokenFor` checks only the token's own `revoked`.
  A leaked project token can therefore mint any number of session tokens that survive its revocation; each is listed and revocable on the page, but nothing revokes them together.
  Either record the minting token on the session token and refuse it once that one is revoked (one check in `authenticate`), or state in the plan that revoking a project token leaves its sessions running; a test either way.
- The session token's role is always null (`src/api/sessions.ts:63`), so a session started by a token with a role loses it in attribution ("agent", not "agent reviewer"); a label matter only, since `.role` is read only by `actorText`.
- The session-token case stays refused under the ruling, and is tested.

## Brief item 4: structure

- Layers: depcruise clean; `store` and `hook` import `#app` and `#core` only; `run-model.ts` imports one type from `#core`.
- Sizes: largest new module `src/app/run-model.ts`, 159 lines.
- Front doors: `src/app/index.ts` exports the run model, `ProjectRuns`, `Runs`, `SessionCredential`, `mayStart`, and `ownTask`, each listed in `tests/app/front-door.test.ts`; `#store` adds `SqliteRuns`.
- Usage types: `TokenCounts` and `Usage` exist only at `src/app/run-model.ts:3-10`; `src/hook/usage.ts` and `report.ts` import them from `#app`; the hook front door exports only `totalUsage`; no copy left (grep over `src` and `tests`).
- Wire names: `session-heartbeat { session }`, `session-status { session, status }`, `session-steps { session, steps: { text, state }[] }`, `session-usage { session, claudeSession, usage }`, as the plan's table (`src/api/sessions.ts:16-25`); `session-show` and `session-list` are additions (builder's call 9).

## Brief item 5: tests against the Done lines

- Tests per layer: app, store, api, cli, and e2e each have a new file.
- Session token refused on another task, project, session, and after end: one API test; the another-project case is a guard; the rest fail without the slice.
- Project token on a live session accepted, on an ended one refused: `a_project_token_reports_on_a_live_session_and_not_an_ended_one`; fails without `runRefusal`'s ended check.
- Planner session child under its own task, refused under another: API, app, and e2e tests; fail without the `ownTask` check in `record`.
- Sixty heartbeats leave one event: API, app, and store tests; each fails without `heartbeatDue`; none concurrent (M5).
- `rebuild` replays sessions: `rebuild_replays_runs_and_their_tokens`; fails without the `runs` clear (the stray row) or the apply; partial (M5).
- No migration count pinned: not met (M2).
- Nothing vacuous found.

## Also seen

- `src/store/runs.ts:73-87`: `start` issues the token without `SqliteAccounts`'s `lock(tx, "tokens")`; harmless with one server process on one connection, but it differs from `issueToken` should a second process ever write.
- `src/store/accounts.ts:144-148`: `tokenFor` parses every token row on each request; every session now adds a row that stays after revocation, so the scan grows with the number of sessions ever run.
- `src/store/sqlite-store.ts:43-45`: making `r-` a thread subject is not in the plan's slice B text; it is untested beyond `workItem` itself, and it is the path of I1's second case.
- `tests/e2e/project.ts:39-42`: `runWith` passes only the given environment plus PATH, so a caller that leaves out `LODGE_TOKEN` gets an unauthenticated run (the builder's report notes it).
- The worktree's untracked `ts/.18ec2febe1beeff7-00000000.bun-build` (from the timed-out compile in my gate run).
