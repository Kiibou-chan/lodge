# lodge server, build step 2: tasks, reporting sessions, artefacts, briefs, and the waiting list

**Goal:** the server holds tasks, the agent sessions that report on them, and the artefacts they leave; a new session starts from a task's brief; and one person sees everything that waits on them across their projects.
All of it is reachable through the API and the `lodge` command; the interface is build step 3 and gets none of this plan's work beyond what the minimal page already shows.

**Spec:** `lodge spec`; the entries this plan builds are those saying "From build step 2": s-d1dd20, s-8v6ek2, s-cf0qph, s-nfgv2t, s-yenn11, s-paf12c, s-raw3fj, s-rx3eqg, s-awkdkw, s-n242p0, s-c0zke5, s-a2y9t3, s-kagv3e, s-xakcm0, s-er4t45, and s-z0zk7y, with s-h4x7bx (children) and s-pyr5rx (sent back with a reason) where they need no workflow.
The plan argues from them, never over them; where they disagree with this plan, they win and the builder reports it before building around it.

**Process:** the author's words of 2026-11-28 10:12, "same rules as for tonight's work", "more work in parallel or on more capable models for one shot implementations", and "a good balance between quality and speed".
So: slices in waves, each slice one Opus builder in its own worktree, one review per slice, a fix round only for Blocking or Important findings, the gate once on the merged branch, no separate plan review, and no security review beyond a light look at the session tokens.

## Global constraints

- Everything is under `ts/`; the Python lodge 0.2 under `src/` is not touched.
- The gate is `sh scripts/check-ts.sh` with `~/.cache/lodge-work/bin` first on `PATH` (bun 1.3.14); `tests/api/challenge-limit.test.ts` times out on a loaded machine and passes alone.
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

## Wave 2 (two slices, in parallel, off the merged wave 1)

### B. Sessions that report (`server-tasks-b`)

A session on a task: ID, agent (free text such as `claude-code` or `codex`), status, reported steps each with a state, the last heartbeat, and reported usage (or unknown).
Operations: start (by the person or a project token; answers the session ID and its token, shown once), report steps, report status, heartbeat, report usage, ask (opens a thread on the task as the session, call 7), messages (replies to its questions since a given point), and end (revokes the token).
The command: `lodge session start|report|status|heartbeat|usage|ask|messages|end`, reading `LODGE_SESSION` and `LODGE_TOKEN`.
Done: tests per layer; a session token is refused on another task, on another project, and after end; a reopen reason from slice A becomes a thread message.

### C. Artefacts (`server-tasks-c`)

An artefact on a task: ID, name, kind (`mock`, `report`, `review`, `brief`, or `other`), and versions; each upload is a new version, nothing is overwritten (s-cf0qph), and an artefact outlives its task being done (s-er4t45).
Operations: upload (new artefact or new version), list for a task, show (versions with size, hash, who, when), download a version, and the artefact's own thread through slice T (s-xakcm0).
A task's "built from" link is checked against a real artefact here (s-z0zk7y).
The command: `lodge artefact add|list|show|get`, reading the bytes from a file and writing a download to a file or standard output.
Done: tests per layer, a binary round trip byte for byte, an upload over the limit refused with the usage error, and `rebuild` replaying versions.

## Wave 3 (three slices, in parallel, off the merged wave 2)

### D. The hand-over brief (`server-tasks-d`)

`lodge brief <task>`: one text a session reads first, with the task's title, text, step, parent and children, its artefacts (newest version of each, with how to fetch it), the decisions whose work item is the task, and its open threads (s-awkdkw).
Done: a golden-text test over a made-up task, and a test that a closed thread and a replaced decision are left out.

### E. The waiting list, completed (`server-tasks-e`)

Slice W's list gains work-item threads and session questions with their task context, and an answer given there reaches the asking session's messages (s-rx3eqg).

### F. Hooks that report (`server-tasks-f`)

Slice U's payloads are sent to slice B's operations by `lodge hook`, with a short timeout and silence on failure; `lodge hook settings` prints the `.claude/settings.json` block for PostToolUse and Stop; the README says how to install it.
Done: an e2e test through the in-process server for each event, and one for the server being unreachable.

## After the waves

One whole-branch review on Opus, a fix wave, `sh scripts/check.sh` on the merged branch, the plan and its ledger moved to `plans/done/`, the coordinator's calls above recorded with `lodge add`, and the report to the author with what is hers to rule.
