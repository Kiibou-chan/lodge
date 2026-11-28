# lodge server, build step 2: tasks, reporting sessions, artefacts, briefs, and the waiting list

**Goal:** the server holds tasks, the agent sessions that report on them, and the artefacts they leave; a new session starts from a task's brief; and one person sees everything that waits on them across their projects.
All of it is reachable through the API and the `lodge` command; the interface is build step 3 and gets none of this plan's work beyond what the minimal page already shows.

**Spec:** `lodge spec`; the entries this plan builds are those saying "From build step 2": s-d1dd20, s-8v6ek2, s-cf0qph, s-nfgv2t, s-yenn11, s-paf12c, s-raw3fj, s-rx3eqg, s-awkdkw, s-n242p0, s-c0zke5, s-a2y9t3, s-kagv3e, s-xakcm0, s-er4t45, and s-z0zk7y, with s-h4x7bx (children) and s-pyr5rx (sent back with a reason) where they need no workflow.
The plan argues from them, never over them; where they disagree with this plan, they win and the builder reports it before building around it.

**Process:** the author's words of 2026-11-28 10:12, "same rules as for tonight's work", "more work in parallel or on more capable models for one shot implementations", and "a good balance between quality and speed".
So: slices in waves, each slice one Opus builder in its own worktree, one review per slice, a fix round only for Blocking or Important findings, the gate once on the merged branch, no separate plan review, and no security review beyond a light look at the session tokens.

## Global constraints

- Everything is under `ts/`; the Python lodge 0.2 under `src/` is not touched.
- The gate is `sh scripts/check-ts.sh` with bun 1.3.14 on `PATH`; `tests/api/challenge-limit.test.ts` times out on a loaded machine and passes alone.
- Structure rules hold as they are (`ts/tests/structure/table.ts`, `ts/.dependency-cruiser.cjs`): modules of at most 300 lines, flat package folders, adapters import only `app` and `core`, `app` and `core` pure, every export read by a test or an entry.
  No rule is loosened; a slice that needs a new package folder or edge stops and reports.
- Test-first; each new test is seen to fail before its code; no test opens a socket, touches a real repository, or uses the network; fixtures are a made-up project.
- Tasks, sessions, artefacts, and their threads stay out of the export to git (design, "Export to git").
- No secret in a URL, a log line, or the repository; tokens are stored only as SHA-256 hashes.
- User-facing text and Markdown: British English, no em-dashes, the Oxford comma, one sentence per line; code comments state the fact.
- The builder commits on its own slice branch with explicit paths and pushes it to `origin`; never `main`, never `server-tasks`.

## Calls made (the coordinator's, each open to the author)

1. Tasks, sessions, and artefacts are events with their own projection tables (one migration per slice, appended in order of merge), not files in the project tree, since the tree is what the export writes.
2. IDs: a task is `k-`, a session `r-`, an artefact `a-`; `t-` is taken by tokens.
3. Until workflows exist (build step 5), a task carries a free-text `step` and a state of `open` or `done`; a parent cannot be `done` while a child is open, and a child has no children.
4. A thread on a task or an artefact is the same thread model as on a record (ask, reply, close, the held rule for a person's words), with `about` naming the task or artefact; there is one thread implementation.
5. An artefact version's bytes travel base64 in the JSON body, within the existing 8 MiB limit, and are stored as a blob with their SHA-256, media type, and size.
6. A session gets its own token, scoped to its project, task, and session, revoked when the session ends; it may report on and upload to its own task only.
7. A session's question is a thread on its task opened by that session; its answer reaches the session as the thread's reply, read through the session's messages operation.
8. The cross-project waiting list answers only the signed-in person and joins, per project: decisions drafted in their name (held), decisions awaiting their confirmation, and open threads where an agent or session spoke last.

## Wave 1 (four slices, in parallel, off `server-tasks`)

### A. Tasks (`server-tasks-a`)

A task in a project: ID, title, text, kind (`plan` or `task`), parent (one level), assignee (a person of the project or none), step (free text), state, and the artefact it was built from (s-z0zk7y; the ID is checked once slice C exists).
Operations for agents and the person: create, show, list (with children inside their plan), assign, set the step, mark done, reopen with a reason (s-pyr5rx: the reason is kept on the event; it becomes a thread message in wave 2).
The command: `lodge task new|show|list|assign|step|done|reopen`.
Files: new `core`, `app`, `store`, `api`, and `cli` modules for tasks, plus one case each in `store/events.ts`, the migration list, `rebuild`, the API's operation table, and the grammar.
Done: unit tests per layer, an e2e test per command through the in-process server, `rebuild` replays tasks, the gate green.

### T. Threads on things other than records (`server-tasks-t`)

Today `about` must be a decision or specification entry (`core/threads.ts`).
Generalise so a thread's subject is a record or a work item named by ID prefix (`k-`, `a-`), with an injected existence check, the same operations, the same held rule, and the same waiting computation.
Work-item threads are kept out of the export and out of `lodge check`'s record rules; say in the report where they are stored and why.
Done: the existing thread tests pass unchanged; new tests for a thread about a `k-` and an `a-` subject, for refusal of an unknown subject, and for the export leaving them out.

### U. Hook events and usage (`server-tasks-u`)

The hook today handles only PostToolUse for edits and never calls the server.
Add, in `hook` and `cli`: reading the Stop and PostToolUse events from stdin, a pure parser that totals usage (input, output, cache read, cache write tokens, per model) from a Claude Code transcript JSONL file, and the report payloads (heartbeat, status at stop, usage or `unknown` when the transcript is unreadable, s-a2y9t3) handed to an injected `send` function.
No server call yet (wave 3 wires it); the session ID and token come from the environment (`LODGE_SESSION`, `LODGE_TOKEN`).
The hook still always exits 0 and prints nothing a session would read as an error.
Fixtures: a synthetic transcript written for the test; never a real one.
Done: unit tests for the parser (well-formed, truncated last line, missing usage, unreadable file), for each event's payload, and for the existing advice being unchanged.

### W. The waiting list across projects (`server-tasks-w`)

A person-only operation and `lodge waiting --all` (signed-in person; through the page's cookie in tests) that spans every project the person belongs to and returns, per item: its project, its kind (held draft, decision to confirm, thread), the question or title, the options if the asker gave any, and the record or subject it is about with its title, enough to answer without opening it (s-raw3fj).
Built from what exists today (held, review flags, record threads); wave 3 adds work-item threads and session questions.
The minimal page lists the same items under one heading.
Done: tests for two projects with items of each kind, for a person seeing only projects they belong to, and for an agent token being refused.

## Changes after the plan review

Two reviews ran beside wave 1 (`plan-review-spec.md` and `plan-review-build.md` in the plan's folder); their wave 1 findings went to the running builders, and waves 2 and 3 below are rewritten from them.
Calls changed or added, each the coordinator's and open to the author:

9. Work-item event kinds (tasks, sessions, artefacts, work-item threads) do not move a project's `heads.rev`, so they never reject a concurrent record write; each slice keeps its apply cases in a module of its own.
10. Call 6 is replaced: a session token is an `AgentToken` row with a session and a task, minted by `session start` from the person or a project token (narrowing d-kt4jkq, recorded after the waves), listed and revocable on the page.
    It acts as an agent of its project for records and record threads, as a project token does; its work-item writes are limited to its own task, children it creates under that task, and its own session; it cannot issue tokens, and whether it may start a session is asked of one `mayStart(actor, task, agent)` in `app`, which slice B builds answering a person only (the author, 2026-11-28: sessions may start sessions under rules of who may start what; the fixed rule comes with build step 4, the table with step 5).
    A report is accepted with the session's token, or with a project token naming a live session of that project, since a cloud session holds only its environment's project token (d-1zmfdr, s-51ab7j).
11. The agent actor gains the session: `agent(role, session: { id: string; task: string } | null)`; `actorText` is unchanged, and the session ID is in the event body.
    One helper `ownTask(actor, task)` in `app` answers whether an actor may write to a task; B builds it, and C, D, and E call it.
12. Agent sessions are stored under the word "run" (`run-started`, `run-reported`, `run-ended`, a `runs` table), since `session-started`, `session-ended`, and `sessions` belong to the browser sign-in; the command and every user-facing text still say "session".
13. A heartbeat is an event at most once per session per minute; the server drops the rest and answers the same.
14. An artefact version's bytes are held once, in its event's body; the projection holds name, kind, version, size, SHA-256 (computed by the server), a media type that is only a label, who, when, and the event's sequence number.
    Bytes are never served by a GET route or with a content type from the upload: a download is the JSON operation only, so an HTML mock cannot run as the signed-in person (s-pncjp8, s-bd0qv5).
15. On the server a decision made for a task names the task's `k-` ID in `work_item`; the guide says so; s-aq3a5k and s-sgprxs need a wording change that goes to the author.
16. An answer to a session's question is a thread reply; from the page nothing is typed in this plan (the interface is build step 3), so a person answers through an agent's `lodge reply` in their words, held for their approval on the page, which exists.
17. Usage is reported at each stop and once more when the session ends, because Claude Code writes its transcript asynchronously and the last turn can be missing at a stop.

The wire between the hook and the server, fixed here so slices B and F agree: `session-heartbeat { session }`, `session-status { session, status }`, `session-steps { session, steps: { text, state }[] }`, and `session-usage { session, claudeSession, usage: Record<model, { input, output, cacheRead, cacheWrite }> | "unknown" }`.

## Merge task after wave 1 (the coordinator)

Merge A, T, U, and W into `server-tasks` as unions; restore file modes; write `TOP_HELP` by hand; set the final migration count in `ts/tests/store/database.test.ts`; wire T's `workItem` check to A's task table; make a reopen reason a person's thread message on the task; add an e2e test for `lodge ask k-…`; run `sh scripts/check-ts.sh`.

## Wave 2 (two slices, in parallel, off the merged wave 1)

### B. Sessions that report (`server-tasks-b`)

A session on a task: ID (`r-`), agent (free text such as `claude-code` or `codex`), status, reported steps each with a state, the last heartbeat, and reported usage or unknown.
Operations: start (answers the session ID and its token, shown once), steps, status, heartbeat, usage, and end (revokes the token); the wire is the table above.
B builds the session actor and `ownTask` (call 11), the token rules (call 10), and moves the payload types slice U put in `hook` into `app`, so `api` can read them.
Everything a session reports is labelled "reported" in output (s-jqh7hf; the checked state is build step 5).
The command: `lodge session start|steps|status|heartbeat|usage|end`, through slice A's verb-level grammar, reading `LODGE_SESSION` and `LODGE_TOKEN`.
Asking and messages are slice E's.
Done: tests per layer; a session token is refused on another task, on another project, on another session, and after end; a project token naming a live session is accepted and one naming an ended session refused; a planner session creates a child under its own task and is refused under another; sixty heartbeats in a minute leave one event; `rebuild` replays sessions; no migration count is pinned.

### C. Artefacts (`server-tasks-c`)

An artefact on a task: ID (`a-`), name (the attachment name rules of `app/write-attachments.ts`), kind (`mock`, `report`, `review`, `brief`, or `other`), and versions; each upload is a new version, nothing is overwritten (s-cf0qph), and an artefact outlives its task and its session (s-er4t45, s-wgkrmr).
Operations: upload (new artefact or new version), list for a task, show (versions with size, hash, who, when), get a version as base64, and the artefact's own thread through slice T (s-xakcm0).
Storage and serving as call 14.
A task's "built from" link is checked against a real artefact through a port A's code already calls, so C does not edit A's module (s-z0zk7y).
Who may upload is `ownTask`; C runs beside B, so it tests with a hand-built actor of the shape in call 11 and the merge joins them.
The command: `lodge artefact add|list|show|get`, through slice A's verb-level grammar; `Io` gains a byte writer wired in `main.ts` and `cli/files.ts` a byte reader; `get` writes only to a path the user names or to standard output, never to the stored name; a file over the limit (about 6 MiB of bytes within the 8 MiB body) is refused before sending with a sentence naming the limit.
Done: tests per layer, a binary round trip byte for byte, the over-limit refusal on both sides, `rebuild` restoring the bytes, and no migration count pinned.

## Wave 3 (three slices, in parallel, off the merged wave 2)

### D. The hand-over brief (`server-tasks-d`)

`lodge brief <task>`: one text a session reads first, with the task's title, text, step, parent and children, its artefacts (newest version of each, with the command that fetches it), the decisions whose `work_item` equals the task's ID exactly, its open threads, and its sessions' steps labelled "reported" (s-awkdkw, s-gyamm5).
The guide gains the sentence of call 15.
Done: a golden-text test over a made-up task, and a test that a closed thread and a replaced decision are left out.

### E. Session questions, end to end (`server-tasks-e`)

`lodge session ask` opens a thread on the session's task, with options if given (a short list of strings), recorded as opened by the authenticated session and never by the message's `by`.
`lodge session messages` answers the replies to the session's questions after a cursor, the cursor being the event sequence number.
Slice W's list gains work-item threads and session questions with their task's title and step and the options (s-raw3fj, s-fpxzb9), and an answer reaches the asking session's messages (s-rx3eqg, call 16).
Done: an e2e test from ask, through the list, a held reply approved by the person, to messages; a question of another project's session never appears.

### F. Hooks that report (`server-tasks-f`)

Slice U's payloads are sent to slice B's operations by `lodge hook`, on PostToolUse (heartbeat), Stop (status and usage), and SessionEnd (usage once more, then end; call 17), with a two-second abort on the hook's path only and silence on failure.
The `send` the hook gets is built in `main.ts`, since `hook` may not import `cli`.
`lodge hook settings` prints the `.claude/settings.json` block; the README says how to install it.
From U's review: the transcript path must end in `.jsonl`, model names are capped in length and stripped to printable characters, an empty or unparseable transcript answers unknown, and `report` is called inside a guard so the hook still exits 0.
Done: an e2e test through the in-process server for each event, one for the server being unreachable, and one that a missing token is normal when a project token is in the environment.

## After the waves

One whole-branch review on Opus, a fix wave, `sh scripts/check.sh` on the merged branch, the plan and its ledger moved to `plans/done/`, the coordinator's calls above and the author's words of 2026-11-28 on the process recorded with `lodge add`, and the report to the author with what is hers to rule: a person credential for the command (so `lodge waiting --all` can exist), the wording of s-yj4r17, s-0c65f3, s-aq3a5k, and s-sgprxs, and every call above.
s-1csktg (a task's code links) is left to build step 6.
