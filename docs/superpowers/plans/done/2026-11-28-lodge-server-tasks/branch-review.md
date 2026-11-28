# Whole-branch review of `server-tasks` (d4b1e4f..a3940ea)

Model: Claude Opus 5.5 (claude-opus-5-5) for every step, one agent, no subagents.
Scratch: a `git archive` of a3940ea in `ts/` and one of d4b1e4f in `old/ts/`, node_modules linked; the worktree was not touched.
Every bun run was one file under `flock heavy.lock`, `timeout`, and `systemd-run --user --scope -p MemoryMax=2G`; nothing is left running.

Counts: 0 Blocking, 2 Important, 14 Minor.

## Blocking

None.

## Important

### I1 · `lodge session messages` prints untrusted thread text raw to the session

`ts/src/cli/sessions.ts:72-81` (`messagesText`) prints `m.by`, `m.when`, `m.where`, and `m.text` as stored.
Every other place that prints thread words cleans them: `threadText` (`ts/src/cli/thread-output.ts:15-17`, `oneLine` and `suppliedLines`) and the brief (`ts/src/app/brief-text.ts:35-41`, behind the bar).
This output is the one a session's model reads as the answer to its question (s-rx3eqg), and anyone holding the project token can reply in that thread unheld.
Failing input: the scratch file `hostile.test.ts`; a project-token reply holding `\u001b[31m`, `\r`, U+202E, and U+E0041 (a tag character, invisible on a terminal, read by a model) comes back from `session-messages` unchanged, and `messagesText` splits only on `\n`, so the `\r` and the escapes reach the terminal.
Smallest fix: `oneLine` on `by`, `when`, `where`, and `suppliedLines(m.text)` for the text, as `threadText` does; a test with that input through `runSession` (`messages` verb) seen failing first.

### I2 · The end of a session is bound to the first Claude Code session that reports usage, so a nested run can end it and a `/clear` can keep it live for ever

`ts/src/app/run-model.ts:126-130` refuses `end` from any Claude Code session but `run.usage[0].claudeSession`; `ts/src/hook/report.ts:54-61` sends usage at every Stop and SessionEnd.
The scratch file `end.test.ts`:
- a nested `claude` that reports usage before the outer session's first Stop becomes "first"; its SessionEnd ends the run (200) and revokes the token, and the outer session's later reports are 401, which the hook swallows, so the session goes on unreported;
- usage under `before-clear`, then under `after-clear`, then `end` from `after-clear`: 409 "is ended only from Claude Code session before-clear", and the token still authenticates (heartbeat 200).
I believe Claude Code gives a new `session_id` after `/clear` (SessionStart's `source: "clear"`), but have not verified it; if it does, every session that is cleared once is never ended by its hook, and its token, which writes records as an agent of the project, never expires.
The README states the opposite of the first case (`README.md`, "a `claude` run nested inside the session ... does not end it").
Smallest fix now: correct the README sentence and name the two cases; the binding itself needs a ruling (options: bind on the first report of any kind, the heartbeat carrying `session_id`; a SessionStart hook with `source: clear` reporting the new ID so the server moves the binding; an expiry on session tokens).
Cost if left: live session tokens accumulate with every cleared session, and the page shows them live.

## Minor

### M1 · Holding and declining a work-thread message move `heads.rev` (call 9)

`ts/src/store/sqlite-store.ts:33-41` (`hold`, kind `held`) and the decline at `:160-165` (kind `declined`) are not in `WORK_ITEM_EVENTS` (`ts/src/store/events.ts:47`), so they take the record path, which bumps `heads.rev` (`:126`); slice T fixed only the approval (`work-approved`).
The scratch file `replay.test.ts` logs the steps that moved `heads.rev`: exactly "reply held" and "decline work message", in each of three rounds; the main path of call 16 (an agent's reply in the person's words) is a held work-thread message.
Effect: a concurrent record `add` is rejected and retried, and fails after three ("other changes reached the store three times", `ts/src/app/writes.ts:82`).
Fix: `work-held` and `work-declined` kinds in `WORK_ITEM_EVENTS` when the held body's ref is a work thread, or have the `held` and `declined` cases skip the bump for a work-thread hold.

### M2 · Four copies of the one-line check, and none refuses format characters

`[\p{Cc}\p{Zl}\p{Zp}]` is written at `ts/src/core/tasks.ts:60`, `ts/src/app/run-model.ts:70`, `ts/src/app/ports.ts:136`, and `ts/src/api/tokens.ts:26`, while `ts/src/core/text.ts:47-50` holds `HIDDEN` and `hasHidden`, which also catch `\p{Cf}` and variation selectors.
So titles, steps, statuses, agents, model names, and reopen places store U+202E, U+200B, and tag characters (hostile scratch: `task-new` and `session-status` answer 200 with them); the command strips them on display (`oneLine`), but the JSON and the page (`textContent`, `ts/src/api/page.js:182-185`) show them, so a title can reorder itself on the page.
Fix: one `isOneLine(text)` in `core/text.ts` built on `HIDDEN`, used by all four.

### M3 · A project token cannot ask or read messages, so a cloud session cannot (settled: legal until build step 4)

Matrix rows `session-ask` and `session-messages`: person and project token 403 "only a session's token asks".
s-rx3eqg is build step 2 and says nothing of cloud sessions; s-51ab7j (cloud identity from a checked session ID) is build step 4.
So this is not a gap of step 2; step 4 must widen both operations to "a project token naming a live session", checked as reports are (`ts/src/app/runs.ts:57-62`), or a cloud session reports but never hears an answer.

### M4 · `projectTokenOf` keyed by the actor object (settled: guarded by a test)

`ts/src/api/auth.ts:7-11,30`: a copied actor (`{ ...actor }`) has no entry, so `session-start` records `mintedBy: null` and the session token outlives its minter's revocation, failing open.
Nothing copies the actor between `authenticate` and `sessionOperation` today (`ts/src/api/http.ts:80-81`, `ts/src/api/sessions.ts:108-112`), and `tests/api/sessions.test.ts:68` (`revoking_a_project_token_revokes_the_session_tokens_it_minted`) fails on such a copy.
Cleaner, not needed now: `authenticate` answers `{ actor, token }`.

### M5 · `projects`, `tokens`, and `token-revoke` span every project (settled: moot until members sign in)

Matrix row "token-revoke of a token of foreign": the person revokes a token of a project whose only member is `bob` (200); `token-issue` there is refused (403 not a member).
Only the setup person can sign in (`ts/src/api/session.ts:20`, `person(setup.person)`), and the setup person owns the server, so no one is exposed today.
At build step 7 (s-pjnxhg, members) this becomes Important: filter `tokens` and `projects` by membership and check it in `token-revoke` (`ts/src/api/person.ts:53-55`).

### M6 · The command trusts the nearest `.lodge.toml` when `LODGE_SERVER` is unset (settled: as at d4b1e4f)

`ts/src/cli/commands.ts:90-92` sends `LODGE_TOKEN` to `serverOf(settings)` of the repository holding the working folder, as d4b1e4f did (`old: commands.ts:75-76`); the hook does not (`ts/src/cli/hook-send.ts:41-48`, `CLAUDE_PROJECT_DIR` only).
`lodge session start` prints the `LODGE_SERVER` to set (`ts/src/cli/sessions.ts:100-104`), so the documented setup closes it; a session without it that runs `lodge brief` inside a cloned repository sends its token there.
Fix if wanted: refuse to send a token from `LODGE_TOKEN` when `LODGE_SESSION` is set and `LODGE_SERVER` is not.

### M7 · `lodge task reopen` cannot succeed from the command

The command holds only agent tokens, and reopen is a person's act (matrix row task-reopen: project token and session 403); the only e2e test is the refusal (`ts/tests/e2e/tasks.test.ts:110`), and the page has no reopen (build step 3).
`task -h` lists it as "a person's act" without saying where a person does it.
Fix: say in its help that a person sends a task back on the page, from build step 3, or leave the verb out until the person credential the plan puts to the author exists.

### M8 · The brief's guard is narrower than the reads it gathers

`ts/src/app/brief.ts:72-77` refuses a session the brief of another task, but the same session reads that task, its artefacts, its threads, and its sessions (matrix rows task-show, artefact-list, threads, thread, session-list: 200 for "elsewhere").
The guard protects nothing; either drop it or narrow the reads, which is a design call for the author.

### M9 · Record and record-thread events written by a session do not name it (call 11, B review M3, open)

Task and work-thread events carry the session (`ts/src/store/task-events.ts:30-42`, `work-thread-events.ts:13,36,50`); `add`, `ask`, `reply`, and `close` on records record only `actorText`, so which session wrote a record is not recoverable.

### M10 · Work threads skip the append-only rules (slice T's M3): what it allows

Through the API nothing: only `writeMessage` reaches `publishWorkThread` (`ts/src/app/work-threads.ts:63-86`, `ts/src/store/sqlite-store.ts:110-141`), and it only appends or closes.
What is lost is the second line of defence: the store takes whatever text the caller gives against a matching base, and `lodge check` never reads work threads, so a code path or a hand edit of the database that rewrites an earlier message, changes `about`, or reopens a closed thread passes unseen, and the stored `cursors` and `writers` are cut to the new message count (`work-thread-events.ts:21-31`).
Fix when wanted: run the immutability check of record threads on `publishWorkThread`'s old and new parse.

### M11 · The guide teaches only `brief`

`ts/src/cli/guide.md` gained the brief and the `work_item` sentence of call 15, but names none of `lodge task`, `lodge session` (steps, status, ask, messages), or `lodge artefact`; an agent that reads the guide, as `TOP_HELP` tells it to, learns to ask and read answers only from `-h`.

### M12 · `artefact get -h` leaves out its two refusals

`get` refuses a terminal standard output and an existing `--out` file (`ts/src/cli/artefacts.ts:56-58,80`); its help says "write a version's bytes to FILE, or else to standard output".

### M13 · The page's waiting items drop the task context the API carries

`ts/src/api/page.js:182-185` shows project, kind, question, about, asker, and options, but not `item.task` (title and step), which `ts/src/app/waiting-across.ts:44-45,71-79` fills for work-item threads; s-raw3fj asks for "enough task context to answer without opening the task".
One `detail(entry, "Task", ...)` line; the interface proper is build step 3.

### M14 · `sessionMessages` skips an unreadable thread silently

`ts/src/app/session-questions.ts:65-68` parses its rows without `withWork`, so a stored text that does not parse drops that thread's answers with no `problem:` line, while every other read lists it (`ts/src/app/work-threads.ts:24-41`).

## Authority matrix

The scratch file `matrix.test.ts`, a fresh world per cell; full messages in a scratch file `matrix.md`.
Columns: the person (cookie); the project token of `work`; "own", a session token on plan `k`, minted by the project token; "elsewhere", a session token on task `k2`; "orphan", a session token on `k` whose minting project token was revoked; a token of project `other` (the person is a member); a token of project `foreign` (only `bob`).
`s0` is a session on `k` started by the person; `a` an artefact on `k`.
The hook's operations are the four reporting rows (`session-heartbeat`, `-status`, `-usage`, `-end`).

| operation | person | project | own | elsewhere | orphan | otherProject | foreignProject |
|---|---|---|---|---|---|---|---|
| task-new, top level | 200 | 200 | 403 own task only| 403 own task only| 401| 403 project | 403 project |
| task-new, child of k (plan) | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| task-show | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| task-list | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| task-assign | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| task-step | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| task-built-from | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| task-done k2 | 200 | 200 | 403 own task only| 200 | 401| 403 project | 403 project |
| task-reopen k (open, so 409 for the person) | 409 open| 403 person only| 403 person only| 403 own task only| 401| 403 project | 403 project |
| brief k | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| brief k2 | 200 | 200 | 403 own task only| 200 | 401| 403 project | 403 project |
| session-start on k | 200 | 200 | 403 no start | 403 no start | 401| 403 project | 403 project |
| session-steps on s0 (person-started, on k) | 200 | 200 | 403 own session only| 403 own session only| 401| 403 project | 403 project |
| session-status | 200 | 200 | 403 own session only| 403 own session only| 401| 403 project | 403 project |
| session-heartbeat | 200 | 200 | 403 own session only| 403 own session only| 401| 403 project | 403 project |
| session-usage | 200 | 200 | 403 own session only| 403 own session only| 401| 403 project | 403 project |
| session-show | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| session-list | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| session-end | 200 | 200 | 403 own session only| 403 own session only| 401| 403 project | 403 project |
| session-status(own) | 200 | 200 | 200 | 403 own session only| 401| 403 project | 403 project |
| session-ask | 403 session only| 403 session only| 200 | 200 | 401| 403 project | 403 project |
| session-messages | 403 session only| 403 session only| 200 | 200 | 401| 403 project | 403 project |
| artefact-add on k | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| artefact-add on k2 | 200 | 200 | 403 own task only| 200 | 401| 403 project | 403 project |
| artefact-list | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| artefact-show | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| artefact-get | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| ask about k2 | 200 | 200 | 403 own task only| 200 | 401| 403 project | 403 project |
| ask about artefact a (on k) | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| reply in a thread about k | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| reply in a thread about session s0 | 200 | 200 | 403 own task only| 403 own task only| 401| 403 project | 403 project |
| reply as ada (held) about k | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| close a thread about a | 200 | 200 | 200 | 403 own task only| 401| 403 project | 403 project |
| threads | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| thread | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| waiting | 200 | 200 | 200 | 200 | 401| 403 project | 403 project |
| waiting-across | 200 | 403 person-only | 403 person-only | 403 person-only | 401| 403 person-only | 403 person-only |
| held (scratch sent no project: not a finding) | 400 usage| 403 person-only | 403 person-only | 403 person-only | 401| 403 person-only | 403 person-only |
| tokens | 200 | 403 person-only | 403 person-only | 403 person-only | 401| 403 person-only | 403 person-only |
| projects | 200 | 403 person-only | 403 person-only | 403 person-only | 401| 403 person-only | 403 person-only |
| token-issue | 200 | 403 person-only | 403 person-only | 403 person-only | 401| 403 person-only | 403 person-only |
| token-revoke of a token of foreign | 403 not member| 403 person-only | 403 person-only | 403 person-only | 401| 403 person-only | 403 person-only |
| token-revoke(foreign) | 200 | 403 person-only | 403 person-only | 403 person-only | 401| 403 person-only | 403 person-only |

Surprises, each settled above or fine: the person and the project token are refused `session-ask` and `session-messages` (M3); a session cannot reply in a thread about a sibling session on its own task (row "reply in a thread about session s0"), since `sessionMayWriteAbout` takes an `r-` subject only when it is the session itself (`ts/src/app/work-threads.ts:50-63`), defensible; the brief is the one read a session is refused (M8); the person revokes a token of a project she is not in (M5).
No cell lets a token of another project, a revoked minter's session token, or a session token outside its task write anything.

## Events and replay

- Every new kind is in `WORK_ITEM_EVENTS` (`ts/src/store/events.ts:47`): six task kinds, `work-thread`, `work-approved`, `run-started`, `run-reported`, `run-ended`, `artefact-uploaded`; none moves `heads.rev`, measured in `replay.test.ts`; the two record kinds a work thread still uses are M1.
- `rebuild` equals live on every table (heads, files, members, held, tasks, work_threads with cursors, writers, and options, runs, artefacts, tokens, sessions, setup, project_settings) after three rounds of: a plan, a session, a child created by the session, step, assign, three heartbeats a minute apart, steps, status, usage, two artefact versions (one binary), built-from, a session question with options, a held reply approved, a held reply declined, an artefact thread, messages, done, end, reopen.
- Migrations 4 to 8 on a database built by d4b1e4f's code (a scratch file `seed-old.test.ts`: a decision, a record doubt, a held draft, two tokens, a cookie session, two projects): opened at schema 8, old tokens read with `session` and `mintedBy` null (`ts/src/store/accounts.ts:160`), the same history then ran on it, and `rebuild` again equalled live.
- Work threads and the append-only rules: M10.

## Untrusted content

- Stored with a cleaner or a refusal: artefact names (`plainNameProblem`, refuses hidden characters), media types (printable ASCII), options (`oneLine`, bounded, deduplicated), titles, steps, statuses, agents, model names (Cc and line breaks refused, Cf kept: M2).
- Printed by the command: task, session, artefact, thread, and waiting lines through `oneLine` or `suppliedLines`, except `lodge session messages` (I1).
- The brief: every supplied field behind the bar, cleaned and bounded.
- The page: every new waiting-list field through `element`/`detail`, which set `textContent` (`ts/src/api/page.js:33`); nothing reaches `innerHTML`, so no markup runs; format characters show (M2).
- Artefact bytes: never served under a media type; `get` checks the SHA-256 and refuses a terminal.

## Structure

- No rule, baseline, or config loosened: `git diff d4b1e4f..a3940ea -- ts/tests/structure scripts ts/knip.json ts/biome.json ts/.dependency-cruiser.cjs ts/tsconfig.json ts/package.json ts/bun.lock` is empty.
- Slice F's numeric flags: gone; merge 2 (50161f3) replaced them with `stat`, `open(path, "r")`, and an `fstat` identity check (`ts/src/cli/transcript.ts`, `ts/src/cli/files.ts`), so the rule is kept, not stepped round; no `O_` constant is left in `src`.
- Largest changed modules: `app/threads.ts` 273, `api/page.js` 264, `app/writes.ts` 254, `store/sqlite-store.ts` 247; none at 300.
- Unused exports: knip clean in the passed gate; none seen by reading.
- Two implementations of one job: the one-line check (M2); the step from an artefact to its task is written twice (`ts/src/app/work-threads.ts:59-60`, `ts/src/app/waiting-across.ts:71-79`); stored work threads are parsed in three places on one core function (`app/work-threads.ts:26`, `app/session-questions.ts:68`, `store/projects.ts:100`), one of them without the problem list (M14).

## The plan's calls 1 to 17

| Call | Verdict | How |
|---|---|---|
| 1 Events with projection tables, one migration a slice | Built as called | Migrations 4 tasks, 5 work threads, 6 runs and `tasks.session`, 7 artefacts, 8 `writers`; none in the export. |
| 2 IDs `k-`, `r-`, `a-` | Built as called | `ts/src/core/work-items.ts`. |
| 3 Free-text step, open or done, one level, no done parent with an open child | Built as called | `ts/src/core/tasks.ts:93-153`; a plan holds children, a task does not. |
| 4 One thread model with `about` a task or artefact | Built, wider | Also `r-` (a session) as subject, which the plan did not name (B review). |
| 5 Bytes base64 in JSON within 8 MiB, a blob with hash, type, size | Built as call 14 replaced it | 6,000,000 bytes, refused on both sides. |
| 6 A session token of its own | Replaced by call 10 | |
| 7 A session's question is a thread on its task, answered through messages | Built as called | `session-ask`, `session-messages` with an event cursor. |
| 8 Waiting list for the signed-in person across projects | Built, differently in the command | API and page as called; `lodge waiting --all` only points to the page, since the command holds no person credential (the author's to rule). |
| 9 Work-item kinds leave `heads.rev` | Built except two kinds | Held and declined work-thread messages move it (M1). |
| 10 Session token as an `AgentToken` row; reports by the session token or a project token naming a live session; no token issuing; `mayStart` | Built, one reading | `mayStart` answers yes for the person and a project token, no for a session token; the call's "answering a person only" read as "a session token may not start"; if the author meant the person alone, project tokens must be refused (`ts/src/app/session-rules.ts:16-18`). |
| 11 `agent(role, session)`, `actorText` unchanged, session in the event body, one `ownTask` | Built in part | `ownTask` is the one predicate for tasks, artefacts, threads, and the brief; record events do not name the session (M9). |
| 12 Stored as "run" | Built as called | `run-started`, `run-reported`, `run-ended`, `runs`; user text says "session". |
| 13 One heartbeat event a minute | Built as called | Sixty concurrent heartbeats leave one event (`tests/api/session-scope.test.ts`). |
| 14 Bytes once in the event body, no GET route | Built as called | Every route is POST JSON (`ts/src/api/http.ts:44`); `rebuild` restores the bytes. |
| 15 A task's decisions name its `k-` in `work_item`, the guide says so | Built as called | Guide line added; the s-aq3a5k and s-sgprxs wording stays with the author. |
| 16 An answer is a thread reply, held for the person's approval | Built as called | Held reply delivered to messages only once approved, a declined one never (replay scratch and `tests/api/session-questions.test.ts`). |
| 17 Usage at each stop and once more at the end | Built as called | `ts/src/hook/report.ts:51-61`; the end binding is I2. |

## Documentation

- `TOP_HELP` (`ts/src/cli/grammar-data.ts:9`) and every new command's `-h` match what the commands do, except `task reopen` (M7) and `artefact get` (M12).
- `guide.md`: M11.
- README "Sessions that report": accurate on destinations, deadlines, bounds, and `/clear` not ending the session, wrong on nested runs (I2), silent on a cleared session never ending (I2).

## Also seen

- No `-progress.md` ledger for this plan, and the slice reports and reviews lived outside the repository; the plan's folder holds only U's report and review and the two plan reviews, so moving the plan to `done/` moves no record of slices A to F, T, or W (`CLAUDE.md:11-12`).
- The file-access rule (`ts/tests/structure/calls.ts:182-186`) inspects only `open`/`openSync` flags, so `readFileSync(p, { flag: "w" })` or `createReadStream(p, { flags: "w" })` would write unseen; the gap slice F used, worth closing in the rule (the author's call, as a rule change).
- Revoked session tokens stay on the page's token list for ever (`ts/src/api/page.js:188-196`), one per session ever run; with `tokenFor`'s full scan (B review) the list and the scan grow together.
- A revoked session token leaves its run live (B call 1); a person-minted session token (`mintedBy: null`) is revoked only by its end or by hand.
- `a3940ea`'s tree holds no `.bun-build` stray and no new executable file.
