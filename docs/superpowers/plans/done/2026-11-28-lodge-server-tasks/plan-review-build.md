# Plan review: build step 2 as a build against the existing code

Plan: `docs/superpowers/plans/2026-11-28-lodge-server-tasks.md` (commit c5632f3).
Reviewer: Opus 5.5 (claude-opus-5-5), read-only.
Handles are relative to `ts/` unless they start with `docs/` or name a worktree.
State of the builders when read: only U has a commit (`server-tasks-u` 8a4a5f9, the usage parser); A, T, and W had no change under `ts/` yet.

## Wave 1: findings that bite the running builders

### W1-1 · Blocking · T (wave 1) · where work-item threads live decides the whole slice, and the plan leaves it to the builder

The thread model is a file in the project tree, and four places tie it to records:
`src/core/threads.ts:36-37` refuses any `about` that is not `d-`/`s-`;
`src/core/check-state.ts:41-44` (`unresolved`) makes a thread whose `about` is not a record a check-2 problem, which the check on every write (`src/app/threads.ts:168-175`) turns into CHECK_FAILED;
`src/app/threads.ts:128` resolves the subject with `resolveRef`, records only, and the held path stores `ref: thread.about` (`src/app/threads.ts:97`) and replays it through the same `resolveRef` on approval (`src/app/held.ts:26-56`);
the export writes every tree file, threads included (`src/app/exporting.ts:15-19`), and the store writes only under `lodge/` (`src/app/export-rules.ts:28-38`, used at `src/store/sqlite-store.ts:97`), where any unknown path is a STRAY problem (`src/core/snapshot.ts:63`).
The plan says "say in the report where they are stored and why" (plan:49), so the builder chooses; an events table gives a second thread implementation against call 4 (plan:29), and a file without the four changes below fails the check on the first write or leaks into the export.
Fix, an instruction to T now: work-item threads are ordinary thread files at `lodge/threads/<q-id>.md` written by the one `writeMessage`, with
(a) `parseThread` accepting an `about` of prefix `k-` or `a-` through a predicate local to `core/threads.ts`, not by widening `isId` (`src/core/ids.ts:4`), which records' `rests_on`/`replaces` reading relies on;
(b) `unresolved` (`check-state.ts:42-44`) skipping work-item subjects, their existence being the injected check at write and at approval;
(c) `exportFiles` (`exporting.ts:11-20`) leaving out thread files whose `about` is a work item (parse through `load`), with the export test the plan already asks for;
(d) a subject resolver beside `resolveRef` used by `writeMessage` and by the approval replay, with a test that a held ask on a `k-` subject is approved and published;
(e) the `q-` mint unchanged (`threads.ts:129-133`), so record and work-item threads share one ID space.
Put the resolver in a new file: `src/app/threads.ts` is at 250 lines.

### W1-2 · Blocking · T and A (wave 1 merge) · the existence check has no owner and no shape

T needs "an injected existence check" (plan:48) for `k-` IDs whose table A is building in parallel; neither can wire the other.
`Wiring` is `{actor, store, clock, ids, settings}` (`src/app/state.ts:24-30`), built per request by `lodgesOver` (`src/api/options.ts:29-36`) through a positional `Lodge` constructor (`src/app/lodge.ts:23-25`).
Fix: the plan fixes the seam now as one method on the `Store` port (`src/app/ports.ts:47-69`), for example `subject(id: string): Promise<boolean>`, since `Store` is already per project.
T adds it to `SqliteStore` (answering false until A lands), `MemoryStore` (`tests/app/fakes.ts:31`), and `Forwarding` (`tests/store/interleaving.ts:4`); A does not touch it.
The A-and-T merge (coordinator) makes `SqliteStore.subject` read A's task table, with an e2e test `lodge ask k-…` on a real task; until C, `a-` answers false.

### W1-3 · Blocking · W (wave 1) · `lodge waiting --all` has no person credential to send

Person operations authenticate with `project = null` and refuse any non-person actor (`src/api/person.ts:79`); a person is only a cookie session whose `Origin` must equal `setup.origin` (`src/api/session.ts:11-21`).
The command sends only `Authorization: Bearer` from `LODGE_TOKEN` (`src/cli/settings.ts` `tokenOf`, `src/cli/client.ts`), so `lodge waiting --all` can only ever print the refusal.
Giving the CLI a person credential means a new secret in the environment or a file and a forged `Origin`, which the plan's security stance (plan:10) does not cover.
Fix: W builds the person-only operation and the page only; the command part leaves wave 1, and the CLI person credential goes to the author as a question.
If the coordinator wants a command now, the smallest is `lodge waiting --all` refusing with a sentence naming the page, tested; no new credential.

### W1-4 · Important · A (wave 1, pattern for B and C) · every work-item event moves the record head

`applyEvent` bumps `heads.rev` for every kind but `project` (`src/store/events.ts:103-104`); `Tree.rev` is that head (`src/store/read-tree.ts:28,47-48`); `publish` is REJECTED when it moved (`src/store/sqlite-store.ts:125`); `writeMessage` and `add` retry three times, then Conflict (`src/app/threads.ts:121,185-188,202-204`).
So every task event, and in wave 3 a heartbeat per PostToolUse (slice F), makes a concurrent record write in that project retry or fail.
Fix, to A now: work-item kinds do not bump the head (the condition at `events.ts:103` names the tree kinds, or excludes the work-item ones), and work-item writes take the write lock with `touchHead(tx, project)` without a rev (`read-tree.ts:14-26`, which sets `rev = rev`).
Done adds a test: a record publish on a base read before a task event still publishes.

### W1-5 · Important · A (wave 1, pattern for B and C) · `store/events.ts` and the schema as merge points

Each work-item slice edits the same five places: the `applyEvent` switch (`src/store/events.ts:45-102`, before `default`), the `rebuild` delete list (`events.ts:108-120`), `MIGRATIONS` (`src/store/schema.ts:60-87`), `Tables` (`schema.ts:43-55`), and the `user_version` pins (`tests/store/database.test.ts:47,57,207`, all `3`).
Two slices appending at the same spot conflict; the pins are worse: each slice changes `3` to `4`, git merges the identical edit cleanly, and the merged tree needs `5`.
`rebuild_gives_the_same_tables` compares only heads, files, and members (`tests/store/rebuild.test.ts:22-28`), so a table missing from the delete list is not caught by it.
Fix, to A now (B and C copy it): the slice's apply cases live in its own module returning a boolean, like `applyAccountEvent` (`src/store/account-events.ts:9-62`), chained in one line at `events.ts:100-101`, and its tables are added to `rebuild` in one line; A's test compares its own table before and after `rebuild`.
Coordinator at each merge: migrations in merge order, pins set to the final count.
With W1-1 as proposed, T needs no migration, so wave 1 has only A's.

### W1-6 · Important · U (wave 1) to B and F · the report payload types sit in `hook`, which `api` may not import

U's commit 8a4a5f9 (`server-tasks-u`) exports `Usage` and `TokenCounts` from `src/hook/usage.ts`, and `src/hook/index.ts` there already exports `Report`, `Reporting`, and `Send` from a `report.ts`.
`api` and `store` import only `app` and `core` (`tests/structure/table.ts:1-10`), so B cannot consume these types and will define its own; F then reconciles two shapes.
Fix: U moves the payload types (usage, heartbeat, status at stop) to a new `app` module behind `#app`; the parser can stay in `hook`.
The plan fixes the wire now in one table: B's operation names and body fields, which U's `send` calls and B serves (for example `session-heartbeat {session}`, `session-status {session, status}`, `session-usage {session, usage: {model: {input, output, cacheRead, cacheWrite}} | "unknown"}`).

### W1-7 · Important · all wave 1 slices · every file is mode 755 in every worktree

`git status` in `server-tasks` and in each of `-a`, `-t`, `-u`, `-w` lists 1840 files changed with 0 insertions: mode 100644 to 100755 (`git diff CLAUDE.md`: `old mode 100644, new mode 100755`; `core.filemode` is true).
U's 8a4a5f9 already carries `mode change 100644 => 100755 ts/src/hook/index.ts` and creates its new files as 100755, so each slice commit flips the mode of every file it touches, and main gets executable `.ts` files.
Fix: the coordinator sets `git config core.fileMode false` in each worktree now (or fixes the umask or mount that causes it) and, at merge, restores 100644 on the touched paths (`git update-index --chmod=-x`), U's commit included.

### W1-8 · Important · A, U, and W (wave 1), B, C, and D later · `TOP_HELP` is one line

The command list is one string literal on one line (`src/cli/grammar-data.ts:5`); any two slices that add or change a command's line conflict on it, and git cannot union it.
A adds `task`; U, if it adds a `stop` event, changes the `hook` line and `grammar-data.ts:9-18`, `src/cli/commands.ts:48-49`, and the pins at `tests/cli/grammar.test.ts:147,150,159`; the invalid-choice message lists every command (`src/cli/grammar.ts:96`, pinned at `tests/cli/grammar.test.ts:167`); every new command must join `COMMANDS` in `tests/e2e/help-lists-every-command.test.ts:6-23`.
Fix: W leaves the `waiting` line as it is (`--all` is an option); U owns the `hook` grammar change and A does not touch it; the coordinator rewrites line 5 by hand at each merge, keeping the two-column layout (names at column 4, help at column 14; `artefact` fits).

### W1-9 · Important · A (wave 1), reused by B and C · the grammar has one level of commands

`parse` looks up `DECLARATIONS[name]` and builds the `Command` from one argument list (`src/cli/grammar.ts:91-99`; `Declaration` is one usage, help, and argument list, `src/cli/args.ts:13-17`).
`lodge task new|show|list|assign|step|done|reopen` needs a verb level with its own usage and help per verb; B (`session`, eight verbs) and C (`artefact`, four) need the same.
`grammar.ts` is at 179 lines and the `Command` union at `grammar.ts:5-59` grows by one variant per verb.
Fix: the plan tells A to build the verb-group parsing once, in its own file, with the task verbs' variants and switch beside it, and tells B and C to reuse it (one implementation, the review finding otherwise).

### W1-10 · Important · A (wave 1) · the reopen reason's later thread message needs a place now

Plan:40 keeps the reason on the event and makes it a thread message in wave 2 (plan:75).
A message by a person requires `where`, the place of their words (`src/app/threads.ts:57-63`), and an agent writing as the person is held (`threads.ts:176-177`).
If A's `reopen` operation takes only `reason`, wave 2 changes the operation and the command, and older reopen events lack a place.
Fix: the plan says now who the message is by and where its place comes from (for example, by the reopening actor; for a person, `where` and `when` given to `reopen` as for `reply`), and A's operation takes those fields in wave 1.

### W1-11 · Important · W (wave 1) to B and E · the item shape has no source for "options", and the per-person filter is new code

No thread carries options: `Message` is `{by, when, text, where}` (`src/core/model.ts:136-160`), and `ask` takes no such field (`src/api/operations.ts:18`).
`Lodge.waitingAll` returns `awaitingAuthor`, the decisions any person has to confirm (`src/core/derive.ts:121`); the per-person list is `derived.awaiting` (`derive.ts:21`), which no `Lodge` method exposes.
Held items are per project and need the filter `h.person === actor.name`, as the `held` operation does (`src/api/person.ts:116-123`), and their titles come from `presentHeld` (`person.ts:51-63`).
Fix, to W now: the item type lives in `app` as a union of kinds that E extends, with `options: null` until B or E gives questions options; reuse `presentHeld` for held titles; filter confirmations by `derived.awaiting`.

### W1-12 · Minor · W (wave 1) · "only projects they belong to" needs a second owner that no API makes

The server has one person (`src/app/accounts.ts:1-5`, `src/api/session.ts:11-21`), `project-create` makes that person the owner (`src/api/operations.ts:79`), and the `projects` operation lists every project without a membership filter (`src/api/person.ts:102`, `src/store/projects.ts:58-61`).
Fix: W's test makes the second project with `SqliteProjects.create(project, "bo")` in the test world, and W filters by `members(project)`.

### W1-13 · Minor · A and T (wave 1) · IDs

`mintId` takes `"d" | "s" | "q"` (`src/core/ids.ts:8`), `mintUnused` is typed the same way (`src/app/writes.ts`), and `mint` offers `d` and `s` (`src/api/operations.ts:126`).
Fix: A adds `k`, `a`, and `r` to `mintId`'s prefix union in one edit, so B and C do not edit the same line; tasks are checked for clashes against A's table; T leaves `ids.ts` alone (W1-1 a).

### W1-14 · Minor · A, T, and W (wave 1) · front doors and wiring as union merges

Expect adjacent-line conflicts, all unions, in: `src/app/index.ts` (24 lines; A, T, U, W), `src/app/lodge.ts` (127; T, W, and A if it adds methods), `src/api/operations.ts` `fields` and switch (145; A), `src/api/person.ts` `fields` (134; W), `ApiOptions` (`src/api/options.ts:19-28`; A), and its two builders `src/main.ts:51-95` (121 lines) and `tests/api/world.ts` (106 lines, repeats `main.ts`, parked Minor 8).
Fix: A puts its operations in an app service of its own (not new `Lodge` methods) and its API cases in `src/api/tasks.ts` called from one line in `operate`; the coordinator merges the rest as unions and runs `sh scripts/check-ts.sh` on the merged tree before the next wave branches.

### W1-15 · Minor · all wave 1 slices · knip and parity traps

`knip` runs with `includeEntryExports` over tests, scripts, and `src/main.ts` (`knip.json`), so an export that only a later slice or the merge reads fails the slice's gate; each new export needs a test in the same slice that imports it, and no `/** @public */` tag as a shortcut.
`tests/parity.test.ts` keeps every Python test name in a ported file (`ported_files_keep_every_python_test_name`); a slice that edits a ported test (U in `tests/cli/grammar.test.ts`, T in the thread tests) changes expectations but never renames or drops a test.
`scripts/differential.sh` compares `core` against lodge 0.2 over this repository's own `lodge/` tree only, so T's `core` changes pass it as long as no repository record names a `k-` or `a-` subject; it is run by `sh scripts/check.sh` at the end, not by the slice gate.

## Wave 2

### W2-1 · Important · B (wave 2) and C (wave 2) · a session token needs an identity the actor does not carry, and C needs it in parallel

`AgentToken` is `{id, project, role, label, issued, revoked}` (`src/app/accounts.ts:13-20`), and `authenticate` answers `agent(token.role)` (`src/api/auth.ts:23`): no token ID, no session, no task.
Refusing "another task" (plan:75) needs the task on the actor, and every task, session, and artefact operation comparing it; C's "upload to its own task only" (plan:30, call 6) is checked in C, which runs beside B and cannot see B's actor.
The plan is silent on whether a session token may use the record operations (`search`, `show`, `add`, `ask`, ...).
Fix: the plan fixes the shape before wave 2: `agent(role, session: {id, task} | null)`, an additive field on the agent variant (`src/app/ports.ts:70-77`) with `actorText` unchanged or `agent <role> <r-id>` (choose one); session tokens as `AgentToken` rows with `session` and `task` fields in the existing `tokens` table (`src/store/accounts.ts:106-123`), so `revokeToken` ends them; one helper `ownTask(actor, task)` in `app` that B, C, D, and E call; C tests it with a hand-built actor.
State whether record operations accept a session token (the smallest answer: reads yes, writes as for any agent token of the project).
`tokenFor` scans every token row per request (`store/accounts.ts:119-123`, parked); one token per session makes that scan grow with every session, and heartbeats make it per tool call.

### W2-2 · Important · B (wave 2), F (wave 3) · heartbeats as events are forever

`events` is append-only by trigger (`src/store/schema.ts:64-70`) and `rebuild` replays all of it (`src/store/events.ts:106-123`).
F sends a heartbeat per PostToolUse, so a long session leaves thousands of events that never go away, each also a request with a `tokenFor` scan.
Fix: the plan decides: either the heartbeat updates a non-event column in place (lost on `rebuild`, which is acceptable for "last seen"), or B keeps at most one heartbeat event per session per minute (the server drops the rest); and F's `lodge hook` sends at most one per minute only if a file can hold the last time (filesystem is allowed in `cli`, not in `hook`: `.dependency-cruiser.cjs:89-94`).

### W2-3 · Important · B (wave 2), E (wave 3) · ask and messages overlap E; reopen-to-thread does not need sessions

B's `ask` and `messages` (plan:73) and E's "an answer given there reaches the asking session's messages" (plan:94) are one feature split across two waves; B builds `messages` without the answer path that E adds.
B's "a reopen reason from slice A becomes a thread message" (plan:75) needs A and T only.
Fix, a better cut: B = sessions, their token, steps, status, heartbeat, usage, end (six verbs); the reopen-to-thread step joins the A-and-T merge task after wave 1 (with W1-10's `where`); E = session questions end to end: `ask`, `messages`, their place in the waiting list, and the answer path.
"Messages since a given point" needs a defined point: thread messages have only a minute or second stamp (`src/core/model.ts`, `src/app/threads.ts:64,72`); the file event's `seq` (`files.seq`, `src/store/events.ts:75`) is the natural cursor, so say so in E's brief.

### W2-4 · Important · C (wave 2) · where the bytes live, and how they reach a file or standard output

Call 5 (plan:30) stores "a blob"; a builder following the file pattern puts the bytes in the event body and again in a projection table, so every version is stored twice and `rebuild` copies all of it.
`Io.out` takes a string (`src/cli/commands.ts:30-38`); bytes cannot reach standard output through it; `readExact` refuses anything that is not UTF-8 (`src/cli/files.ts:4-29`).
Base64 in JSON within the 8 MiB body (`src/api/options.ts:38`, `src/api/request-body.ts`) caps an artefact at about 6 MiB, and the refusal the CLI shows is "the body exceeds 8 MiB", which names neither the artefact nor its limit.
Fix: the version event's `body` holds the raw bytes once, the projection holds name, kind, version, size, SHA-256, media type, who, when, and the event `seq`, and `get` reads `events.body` by `seq`; `Io` gains a byte writer wired in `main.ts`, and `cli/files.ts` a byte reader; the CLI refuses a file over the artefact limit before sending, naming the limit, with the server's 413 test kept.

### W2-5 · Minor · B and C (wave 2) · the same seams again, plus A's task module

B and C both edit everything in W1-5, W1-8, and W1-14, and both change A's task code (C checks `built_from`, B or the merge task adds the reopen thread).
Fix: C's `built_from` check goes through a port A's create already calls (a no-op until C), so C does not edit A's module; coordinator merges as in wave 1.

## Wave 3

### W3-1 · Important · E (wave 3) · an answer typed into the page is a person's message and needs a place

A message by a person needs `where` (`src/app/threads.ts:57-63`), and the page has no reply form today (`src/api/page.js`, lists tokens and holds only).
Fix: E's brief names the place recorded for an answer given in the page (for example `lodge page`), and whether the page gains a reply form in this plan, given plan:4 keeps interface work out.

### W3-2 · Minor · D (wave 3) · "decisions whose work item is the task" matches a free string

`work_item` is any optional string (`src/core/headers.ts:81`), and this repository's records hold plan paths there.
Fix: D matches `workItem === taskId` exactly and the guide says agents write the task ID there; no check is added.

### W3-3 · Minor · F (wave 3) · `lodge hook settings` and the timeout

`parse` turns any `lodge hook X` into `{kind: "hook", event: X}` (`src/cli/grammar.ts:67-68`) and `run` answers 0 for anything but `post-tool-use` (`src/cli/commands.ts:48-49`), so `settings` must be handled there; the client has no timeout (parked in the api ledger), so F adds an abort signal on the hook's path only; the hook may not import `cli` (`tests/structure/table.ts:1-10`), so the `send` it gets is built in `main.ts`.

## The waves

Dependencies hold as written: nothing in wave 2 or 3 consumes a name no earlier slice produces, once W1-2's port and W1-6's payload types exist.
Proposed cut:
- Wave 1: A, T, U, W as running, W without the command (W1-3).
- Merge task after wave 1 (coordinator or one small builder): wire T's subject check to A's table (W1-2), the reopen reason as a thread message (W1-10, W2-3), the e2e `lodge ask k-…`.
- Wave 2: B (six verbs, the session actor, W2-1), C (W2-4).
- Wave 3: D, E (ask, messages, waiting, answers), F.
