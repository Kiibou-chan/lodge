# Plan review: lodge server build step 2 against the specification and design

Plan: `docs/superpowers/plans/2026-11-28-lodge-server-tasks.md` (branch `server-tasks`).
Reviewer: Claude Opus 5.5, read-only.
Sources: `lodge spec` (1,658 lines), `lodge show`, `lodge search --by author`, the frozen server design, code under `ts/src` at the `server-tasks` tip.
Order: by the wave each finding bites first.

## Wave 1 (running now)

### 1. Important · A (also T, B, C) · work-item events bump the record tree's concurrency token

Handle: `ts/src/store/events.ts:103-104` (every kind but `project` sets `heads.rev = seq`); `store/sqlite-store.ts:94,125` (`publish` is REJECTED when `base.rev` differs from the head); `app/writes.ts:73-81` and `app/threads.ts:121,185-202` (a few retries, then Conflict).
What is wrong: the plan puts tasks, sessions, artefacts in the same events table with "one case each in `store/events.ts`" (slice A line 42).
As the code stands, every task event, and later every heartbeat (s-c0zke5: one per tool call, slice B and F) and every artefact version, moves `heads.rev`, so a `lodge add` or `lodge ask` that read the tree before it is rejected and retried, and under several reporting sessions ends in Conflict.
`heads.rev` is the record tree's revision (`store/read-tree.ts:5-26`, `Tree.rev`), not a project activity counter.
Fix (builder A now, then B and C): work-item event kinds do not bump `heads.rev`; add them to the `project` exception at `events.ts:103`, with a test that a task event between a read and a publish does not reject the publish.
Work-item concurrency, if needed, uses its own row or the projection table, not `heads`.

### 2. Important · T (bites B, C, E) · where work-item threads are stored is left to the builder, and the obvious place breaks three things

Handle: plan line 49 ("say in the report where they are stored and why"); `app/exporting.ts:10-20` (`exportFiles` copies every file of the tree); `core/threads.ts:36-37` (`parseThread` refuses an `about` that is not `d-` or `s-`); `core/check-state.ts:43-44` (a thread about a missing record is a problem); finding 1 (every file event bumps `heads.rev`); call 1's own reason ("the tree is what the export writes").
What is wrong: the existing path for a thread is a file at `lodge/threads/q-*.md` published through `Store.publish`.
If T keeps work-item threads there, they are exported (against s-f6eaj1, "Tasks, artefacts, and session reports stay out", and the plan's own constraint), they fail to parse in every snapshot load unless core changes, they appear in `lodge threads`, doubts, search, and the timeline, and every session message moves the record revision.
A builder choosing this in wave 1 makes B, C, and E build on it.
Fix (instruction to builder T): work-item threads do not live in the record tree (`files`) or under `lodge/`; they are events of their own kind with a projection, like tasks (call 1), not bumping `heads.rev`; the thread type, the text rules, the held rule, and the waiting computation are the same code, reached through an injected thread store, so call 4's "one thread implementation" holds.
The snapshot, the check, the export, and search stay as they are; `parseThread`'s refusal of other prefixes for record threads stays.

### 3. Important · T · the generalisation contradicts the words of s-yj4r17 and s-0c65f3, and the plan tells the builder the specification wins

Handle: s-yj4r17 ("an `about` naming one decision or entry"), s-0c65f3 ("a doubt or question on a decision or entry"); plan line 7 ("where they disagree with this plan, they win and the builder reports it before building around it").
Against them stand s-ts73yt ("Each task and each question has its own thread"), s-xakcm0, s-pyr5rx, s-anc255, and the author's d-wc9wt2 (SRV-1).
What is wrong: a careful builder T stops at the first conflict, or builds around it unrecorded.
Fix: tell builder T that threads about `k-` and `a-` are backed by s-ts73yt, s-xakcm0, s-anc255, and d-wc9wt2, so it proceeds; add to "After the waves" an edit of s-yj4r17 and s-0c65f3 (about names a record, a task, or an artefact), which changes the specification and so goes to the author (`CLAUDE.md`, "a ruling that changes what the spec says goes to the author").

### 4. Important · U (bites F) · the hook's identity rules cannot work in a cloud session

Handle: plan line 56 ("the session ID and token come from the environment (`LODGE_SESSION`, `LODGE_TOKEN`)"); d-1zmfdr (no `LODGE_TOKEN` in a cloud session, the environment's network secret adds the header on the way); s-51ab7j and s-7vpsy0 (every cloud session in an environment shares one project token, identity comes from the session ID); s-a2y9t3 (usage unknown when a cloud hook cannot read its transcript, so hooks are meant to run in cloud sessions in step 2).
What is wrong: an environment variable is per environment, not per session, so `LODGE_SESSION` cannot name one cloud session; and a hook that treats a missing `LODGE_TOKEN` as "not configured" never reports from the cloud.
Fix (instruction to builder U now): a missing `LODGE_TOKEN` is normal and the payload is still handed to `send`; the session ID comes from an injected lookup (environment first), not from `process.env` directly, so F can add a second source (for example a file `lodge session start` writes in the working tree, or a map from Claude Code's `session_id` on stdin) without changing U.
The hook skips only when no session ID or no server is found.

### 5. Important · W (bites B, E) · "the options if the asker gave any" has no source anywhere in the plan

Handle: s-raw3fj ("the question, any options supplied by its asker"); plan line 63; `core/threads.ts:31` (header keys `id, kind, about, raises, state, opened`, no options); slice B's `ask` (plan line 73) takes no options either.
What is wrong: W is told to return options, but no thread carries them, and no later slice adds a way to supply them, so s-raw3fj is half built after wave 3.
Fix: W returns an `options` field (an empty list for every item it can see today), so its wire shape does not change later; B's `ask` takes an optional list of options and stores it on the work-item thread (finding 2 keeps that off the record file format); E fills the field.
Record threads keep no options unless the author wants them, since that changes the exported layout.

### 6. Minor · U · a heartbeat after every tool call, and nothing from the transcript but totals

Handle: s-c0zke5 ("a heartbeat after each tool call"); `hook/post-tool-use.ts:29-39` (today only `Edit|Write|MultiEdit` matter); s-ydkmyq (never relay Claude session tokens or credentials).
Fix (builder U): the heartbeat payload is built for every PostToolUse whatever the tool, the edit advice keeps its filter; the payloads carry the four token totals per model and nothing else from the transcript (no text, no `transcript_path`, no `cwd`).
F's printed settings block then matches every tool for the heartbeat.

### 7. Minor · A and T · both will edit `core/ids.ts`

Handle: `core/ids.ts:4,8` (`isId` and `mintId` know only `d`, `s`, `q`); A needs `k-`, T needs to recognise `k-` and `a-`.
Fix: A owns the change to `ids.ts` (adding `k`, `r`, `a`); T checks its subject prefixes with its own small test of the prefix and rebases on A at merge, or the integrator takes A's version.

### 8. Minor · A · only a plan has children

Handle: s-d1dd20 ("A plan's tasks are its children"), design "New objects" ("a plan's tasks are tasks under it").
Fix (builder A): a parent must be of kind `plan` and a child of kind `task`; refuse otherwise.

### 9. Minor · A · who set a step, marked done, or sent back is shown, and sending back is a person's

Handle: s-jqh7hf ("lodge never shows a session's claim as a checked fact"); s-pyr5rx ("A person moves a task on with a go, or sends it back with a reason").
Plan line 40 gives reopen to "agents and the person".
Fix (builder A): `task show` names who set the step and who marked it done, with the time; either refuse `reopen` from an agent token, or add the agent's reopen to the calls recorded after the waves.

### 10. Minor · A (bites C) · the built-from link is unchecked in wave 1 and can be set only at creation

Handle: s-z0zk7y; plan line 39 ("the ID is checked once slice C exists").
The mock is usually made before the built task exists, but the link may also be found later.
Fix: A takes `built_from` on create and on a separate set operation, refusing anything but an `a-` ID shape; C checks existence on both and reports links written before C.

### 11. Minor · W · a waiting view on the page is build step 3, and the page is near its size limit

Handle: spec "From build step 3, the browser provides a waiting-list view" (s-8ysrep); `api/page.js` at 241 of 300 lines.
Fix: W's page change stays a plain list under one heading with no answering controls, or is dropped; the operation and `lodge waiting --all` are the deliverable.

### 12. Minor · W · held thread messages wait on the person too

Handle: d-2v8vtk (a relayed message is held "and the thread waits for that person as before, until that person, signed in, approves it"); call 8 names only held decisions.
Fix: W lists held messages as well as held decisions, or call 8 says why they stay on the "Held for approval" list only.

## Wave 2 (not started)

### 13. Important · B · the event kinds and the table for an agent session already exist for browser sign-in sessions

Handle: `store/account-events.ts:14-20` (`session-started` writes the `sessions` table), `store/schema.ts:47,82` (`sessions` table), `api/session.ts:11-21`; `applyEvent`'s default branch routes unknown kinds to `applyAccountEvent` (`store/events.ts:100-101`).
What is wrong: a builder naming agent-session events `session-started` and `session-ended` writes agent sessions into the sign-in table silently, and `session-ended` deletes rows from it.
Fix (brief B): distinct kinds and table, such as `run-started`, `run-reported`, `run-ended`, and a `runs` table, matching the `r-` prefix of call 2.

### 14. Important · B · call 6 lets a session do too little

Handle: call 6 ("it may report on and upload to its own task only"); s-h4x7bx ("The planner session creates child tasks through the API from the plan"); d-9k0dfe and s-ph9z0t ("Agents actually use lodge, so that no decision is written anywhere else"); slice D (plan line 89, decisions whose work item is the task).
What is wrong: a planner session started with its own token cannot create its children, and no session holding only its session token can record a decision or ask about a record.
Fix: a session token acts as an agent of its project for records and record threads, as a project token does (d-kt4jkq); its work-item writes are limited to its own task, the children it creates under that task, and its own session; it cannot start other sessions or issue tokens.

### 15. Important · B · a project token starting a session issues a token, which d-kt4jkq reserves to the person

Handle: d-kt4jkq ("issuing, revoking, and listing tokens ... answer only the person's session cookie"); plan line 73 ("start (by the person or a project token; answers the session ID and its token)").
The narrower scope means no escalation, so the call is sound, but it overrides a recorded decision unrecorded.
Fix: record a decision narrowing d-kt4jkq (a session token is minted by `session start`, from the person or a project token, scoped as in finding 14) with the calls after the waves; session tokens appear on the page's token list and are revocable there.

### 16. Important · B · cloud sessions cannot hold a session token

Handle: d-1zmfdr, s-51ab7j, s-7vpsy0 (finding 4); s-t7wqxn gives a token to each local session only.
What is wrong: if every report must carry the session token, a cloud session, whose header is the environment's project token, cannot report at all in step 2.
Fix (brief B): a report is accepted with the session's token, or with a project token naming the session ID of a live session of that project; a session token is refused for any other session, task, or project and after end (the plan's tests stay).
This is also what build step 4 needs (s-51ab7j), so nothing is redone then.

### 17. Important · C · an artefact must never be served from lodge's origin as what the uploader says it is

Handle: `api/session.ts:11-21` (a person is anyone sending the cookie with `Origin` equal to the server's own origin); the page's person operations include approving held decisions (`api/person.ts`); s-bd0qv5 (HTML mocks only in a sandboxed frame without lodge's origin, build step 3); call 5 (media type stored with the bytes).
What is wrong: an HTML mock with scripts, opened from a lodge URL, runs as the signed-in person and can approve held decisions in her name, against must-not s-pncjp8.
Fix (brief C): download only through the JSON operation as base64, no GET route for artefact bytes and no `Content-Type` taken from the upload in this step; the stored media type is a label; the server computes the SHA-256 itself; artefact names follow the attachment name rules (`app/write-attachments.ts:4-20`); `lodge artefact get` writes only to a path the user names or to standard output, never to the stored name.

### 18. Minor · C · the bytes live in the event

Handle: s-z1zvb4 ("other tables are derived from events and can be rebuilt"), s-j8tp0n.
Fix (brief C): each version's bytes are in its event's body; a projection may index them, and `rebuild` restores them byte for byte (the plan's replay test asserts the bytes, not only the rows).

### 19. Minor · B and E · the asking session is the authenticated one, not the message's `by`

Handle: `app/threads.ts:38-50` (`by` is any role string an agent types).
Fix: B records the opening session from the token or session ID on the thread, and `messages` and E route by that, never by `by`.

### 20. Minor · B · reported steps read as reported

Handle: s-jqh7hf (current, no build step); s-4na883 adds the checked state only from step 5.
Fix: B's output and D's brief label a session's steps and status "reported".

### 21. Minor · B and C · two migrations in parallel

Handle: `store/schema.ts:60-87` (`MIGRATIONS` by index against `user_version`).
Fix: neither builder pins the migration count in a test; the integrator orders them at merge and adds both tables to `rebuild` (`store/events.ts:106-124`).

## Wave 3 (not started)

### 22. Important · D (decided before B merges) · nothing settles how a decision names its task, and decisions are immutable

Handle: s-aq3a5k (`work_item` is "a plan path or a request id", carried by a process decision); s-sgprxs (`work_item` names the work branch); d-z8jm5y (a decision is immutable); plan line 89 ("the decisions whose work item is the task").
What is wrong: three readings of `work_item` exist, and once sessions write decisions against tasks (from B's merge on) the convention cannot be corrected in place.
Fix: record a call before wave 2 merges: on the server, a decision made for a task names the task's `k-` ID in `work_item`, for product and process decisions alike; the `lodge guide` text says so; the specification edit to s-aq3a5k and s-sgprxs goes to the author.

### 23. Minor · F · a heartbeat blocks every tool call

Handle: s-c0zke5; plan line 98 ("a short timeout").
Fix: name the bound (at most a second or two) and send nothing but the payload; an unreachable server costs at most that per tool call.

## Whole plan

### 24. Minor · the entry list misses three "From build step 2" entries

Handle: s-wgkrmr (session outputs belong to the task and outlive the session, slice C), s-gyamm5 (a new session starts from the task context, slice D), s-fpxzb9 (every open session question in one waiting list, slice E).
Also s-1csktg ("A task has code links", no step marker) is not built; design "Build order" item 6 places code views in step 6.
Fix: add the three to plan line 6, and name s-1csktg as left to step 6.

### 25. Minor · process · the 2026-11-28 process overrides recorded rules unrecorded

Handle: `CLAUDE.md` ("no Opus, no Fable (author, 2026-11-14)", "Plan → plan review (two angles)"); d-hpds8j (Sonnet task sessions for plans 2 to 4); d-bc5jk7 (Codex builds); plan line 10 (Opus builders, no separate plan review).
Fix: record the author's 2026-11-28 words with `lodge add` (after `--dry-run`) as her decision narrowing d-hpds8j and d-bc5jk7, so the ledger cites a record.

## Calls made, one line each

1. Events with own projections: consistent with s-z1zvb4 and s-f6eaj1; needs finding 1.
2. Prefixes `k-`, `r-`, `a-`: nothing conflicts (`core/ids.ts:4`, tokens use `t-`); finding 13 for the names behind `r-`.
3. Free-text step, open or done: a stopgap for s-azfcx4 (step 5), cheap to map later; no record settles it otherwise.
4. One thread model: backed by s-ts73yt, s-xakcm0, d-wc9wt2; conflicts with the words of s-yj4r17 and s-0c65f3 (finding 3); storage open (finding 2).
5. Base64 in JSON within 8 MiB: consistent with d-sry12f and d-3ywdhq; the real ceiling is about 6 MiB of bytes, which the usage error should say; serving needs finding 17.
6. Session token: matches s-t7wqxn for local sessions; too narrow (finding 14), overrides d-kt4jkq (finding 15), and cannot reach cloud sessions (finding 16).
7. Question as a thread on the task, answer as its reply: consistent with s-rx3eqg and s-anc255; finding 19.
8. Cross-project waiting list for the signed-in person: consistent with s-paf12c and s-yenn11; held messages (finding 12) and options (finding 5).
