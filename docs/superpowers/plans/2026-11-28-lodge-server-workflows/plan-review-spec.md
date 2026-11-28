# Plan review, build step 5 draft: specification and author decisions

Reviewer: Opus 5.5 (claude-opus-5-5), read-only.
Plan: `2026-11-28-lodge-server-workflows.md` (lines cited as `plan:N`).
Specification read with `lodge spec`, `lodge show --reasoning`, and `lodge search --by author` in `server-tasks` at 9a61ef0; step 2 plan as of that commit.

Coverage: all 34 entries saying "From build step 5" appear in the plan's table (`plan:29-63`); none is missing by ID.
The misses below are in what the plan builds for them.

## Blocking

### B-1 · Workflow set, adoption, and the repository setting are unreachable (B1, B4, C3)

Handles: `plan:279` (the command has no person session), `ts/src/api/person.ts:9-20` (person operations; `import` and `export-target` are on neither the page nor the command, `ts/src/api/page.js:8-22`, no person operation in `ts/src/cli`), step 2 plan line 140 (a person credential for the command is still hers to rule), `plan:377` (agent requests for `workflow-set`, `workflow-adopt`, `process-set` "held for the owner"), `plan:737` (B1 tests "an agent token refused on workflow-set and workflow-adopt"), `plan:878` (`HeldAct.act: "go"` only), `plan:861` (C2's page has only go, send back, and held acts).
What is wrong: these three are person-only, the command cannot carry a person, the page gets no form for them, and C3 holds only a go.
So nobody can adopt a workflow on an existing project (lodge's own imported project among them, section 7 item 2), change a workflow, or set the repository path; with no repository every claim is `unknown` (`plan:264`), so s-ecj6se and s-j1bvy2 are never met in use.
Section 8, call 16, B1, and C3 also disagree with each other on whether these are held or refused.
Smallest change: widen `HeldAct.act` to `go | back | workflow-set | workflow-adopt | process-set`, each carrying its full payload (document text, placements, settings), with `presentHeld` printing the text, the placements, and the path for her to read before approving; B1 and B4 tests assert "held, not applied" instead of "refused"; section 8 says the same.
Alternative: C2 gains the three forms on the page.

### B-2 · An unfetched local clone answers `refuted`, which is wrong information (G1, B3, default `task`)

Handles: s-q4s548 (lodge must not show wrong information), s-jqh7hf, `plan:701` (G1: a commit or branch absent answers `refuted`; only a git failure is `unknown`), `plan:384` (section 8 relies on absent meaning `refuted`), `plan:198-199` (`pushed` checked by `branch`), `plan:701` (`branch` is `refs/heads/<name>`), constraint s-9n7han and s-51ab7j (children run as cloud sessions that push to GitHub), F-1 (`plan:310-313`, local paths only, no fetch).
What is wrong: a cloud session pushes to the remote; the server's local clone does not have that commit or branch until someone fetches, so a true claim is shown `refuted`.
`pushed` checked against `refs/heads/<name>` confirms a local branch, which is not what "pushed" claims, and is confirmed for a branch never pushed if the session ran in that clone.
`merged` has the same staleness in the other direction.
Smallest change: in G1, absence answers `unknown` with "not in the server's copy of the repository", never `refuted`, unless the check fetched first; drop `check: branch` from `pushed` in `DEFAULT_TASK` (or rename the item to what it confirms); section 8's line 384 is rewritten accordingly.
If refutation is wanted, F-1's answer becomes slice G2 (the fetched mirror), not "local paths only".

## Important

### I-1 · Section 2 assumes names step 2 has already settled differently (S1, B2, B3, B4)

Handles: step 2 plan call 12 (agent sessions are `run-started`, `run-reported`, `run-ended`, table `runs`, because `session-started`, `session-ended`, and `sessions` are the browser sign-in; `ts/src/store/events.ts:110` deletes `sessions` in `rebuild`), call 11 (`agent(role, session: { id, task } | null)` and `ownTask(actor, task)`), the fixed wire (`session-steps { session, steps }`), call 9 (each slice keeps its apply cases in its own module); `plan:83-85` (T-2, T-3), `plan:687` (S1 edits "`session-started`'s step 2 case").
What is wrong: S1 as written would edit the sign-in session's apply case and table; T-3's fallback branch is moot.
Smallest change: rewrite T-2 and T-3 from step 2's calls 9 to 12 now (`run-*`, `runs`, `agent(role, session)`, `ownTask`, `session-steps`); S1 edits step 2's run module, not `events.ts`'s session case.

### I-2 · The step is copied in `apply` from another projection, and usage and reports are credited to the start step (S1, A2, B4; planner's doubt on call 13)

Handles: call 6 (`plan:241`, "no apply case computes a step: each event carries the step names it sets"), `plan:267` and `plan:687` (the `session-started` case reads `task_positions`), s-vvtd7f (usage per task and per step), s-r2cc8d (to-do items under the task's step), the default `plan` workflow where the planner does `plan` and `plan-fix` (CLAUDE.md "Build process": `planner` does plans and fix rounds), and step 2 call 17 (usage is cumulative and reported at each stop).
What is wrong: copying from `task_positions` inside `apply` contradicts call 6 and makes replay depend on projection order; crediting a whole session to its first step hides the cost of fix rounds, which is what "usage and stuck work" is for.
Per-step deltas need no table: consecutive cumulative reports of one run, differenced, each credited to the step stamped on the later report.
Smallest change: the run-start, steps-report, and usage-report writes put the task's current step and entry in the event body (as every other event of this plan does); `usageByStep` sums per-run deltas by stamped step, an `unknown` report counted apart; reported to-do items are grouped by the stamped step and entry.
Cheap to reverse: one function in A2 and three body fields.

### I-3 · `next` is redefined against s-3ysqhz (A1, A2, B2)

Handles: s-3ysqhz ("... a check lodge runs, or the next step's start"), design line 102, `plan:124` ("`next` moves the task on when the step's actor says the step is done").
What is wrong: the entry's condition is the start of the next step's session, not the actor's own declaration; the plan's reading lets a session move itself on by assertion.
Under the entry's reading, a run started for the task at the next step (step 2's `session start`) moves a `next` step on, basis `reported`.
Smallest change: build the entry's trigger (a run started for the step after a `next` step moves the task there), keeping `lodge task next` for a person only; or keep the plan's reading and send it to the author as F-4, since it changes what an entry means (CLAUDE.md: "a ruling that changes what the spec says goes to the author").

### I-4 · `then` and `on_fail` make a free graph (A1; planner's doubt on call 3)

Handles: s-68mfam ("a list of steps with named back-edges rather than a free graph"), `plan:118`, `plan:128`, `plan:133-144` (no rule constrains edge direction).
What is wrong: any step may name any step in either edge, so the document is a free graph with a list order beside it.
The explicit pass targets of call 3 are needed (list order alone sends a passing `review` into `fix`, design lines 135 to 145), but nothing keeps them forward.
Smallest change: one rule in A1's check: a `then` names a later step or `done`, except on a fix step (one some `on_fail` names), whose `then` may name an earlier step; an `on_fail` names a fix step or an earlier step.
Both defaults already satisfy it.

### I-5 · `sendBack` refuses every default send-back target (A2, B2, C2)

Handles: `plan:652` ("`sendBack` without `to` takes `onFail` ... and refuses a target after the current step"); in both defaults every `on_fail` target sits after its step (`plan-review` → `plan-fix`, `review` → `fix`, `recheck` → `fix`, `plan:159-179`, `plan:200-213`); s-pyr5rx.
What is wrong: read literally, a person's send-back from any review step is refused.
Smallest change: a send-back target is the step's `on_fail` or any step at or before the current one in the list.

### I-6 · The threshold reads only the newest review, and settles on the first one (A2, B2, defaults)

Handles: `plan:125` ("the newest `review` version uploaded since the step was entered"), `plan:776` (`settleAfter` runs after each review upload), CLAUDE.md "Build process" (plan review in two angles; each task reviewed for correctness, then practice, then design), s-pw47pk, s-0tn1e8 ("follows lodge's build process").
What is wrong: with two or three reviews per step, the first clean review moves the task on before the others arrive, and a later clean review hides an earlier one's Blocking findings.
Smallest change: the threshold reads every review version uploaded at this entry and fails if any has a finding above it; an optional step key `reviews: N` (default 1) makes `settle` wait for N reviews; the defaults set `reviews: 2` on `plan-review` if the author wants lodge's own process as the default.

### I-7 · No slice builds findings on the review upload (B2; s-pttahq)

Handles: call 9 (`plan:249-251`), s-pttahq, s-pw47pk; `plan:743-745` (B2 consumes "`parseFindings` (T-6)", which no assumption, step 2 slice, or slice of this plan creates; B2's Files modify the upload only to call `settleAfter`); step 2 call 14 (the version's projection fields).
What is wrong: the upload's `findings` argument, its refusal without it, its place on the version event and projection, `parseFindings`, and the command's `--findings` file are assigned to nobody.
Smallest change: name them in B2's Files and Produces (or in A2 for `parseFindings` as a pure function), with tests for an upload refused without findings and a pre-existing version read as `findings: null`.

### I-8 · A child reaching `done` never settles its parent, and step 2's state disagrees (B2, B1)

Handles: `plan:743` (B2 hooks `settleAfter` on "step 2's task done of a child"), call 22 and `plan:363` (step 2's `task done` is refused on an adopted project), `plan:205` (a child reaches `done` by `then: done`), s-h4x7bx, s-73ee5k, step 2 call 3 (state `open` or `done`, a parent cannot be done while a child is open).
What is wrong: on an adopted project a child reaches `done` only through a move, which B2 does not hook, so the plan's `build` waits forever; and step 2's `tasks` row keeps `state: open`, which step 2's list, brief, and waiting list read.
Smallest change: `settleAfter(parent)` runs after any move whose `to` is `done`; on an adopted project the task read answers step and state from `task_positions` (one source), with a test that step 2's list shows a child moved to `done` as done.

### I-9 · Children can be worked on before the parent reaches `build` (B2, C1; call 17)

Handles: s-hke5m9 ("child tasks run in order on the plan's branch"), s-h4x7bx (the planner creates the children from the plan), CLAUDE.md "Build process" (build only after plan review, fix, rechecks, and preflight), `plan:281` (call 17 refuses a move out of a child's first step), `plan:848` (a `start` wait for a child `build` with no session).
What is wrong: nothing ties a child to its parent's step, so children created at `plan` get start waits and can be moved while the plan is still at `plan-review` or `plan-fix`; call 17 also gates the move out of `build`, after the work is done, rather than the start.
Smallest change: a child's start wait, an agent's `session start` on it, and an agent's move out of its first step all require its parent at its `children_done` step and no earlier open sibling.

### I-10 · A session can pass its own review step, and cloud sessions are not bound at all (B2, section 8)

Handles: `plan:389` ("A builder's session cannot upload the review that moves its own task on"), `plan:255` and `plan:776` (a threshold move is lodge's, written after any review upload), step 2 call 10 (a session token may upload to its own task; a report is accepted with a project token naming a live session, since a cloud session holds only its environment's project token), s-51ab7j, `plan:254` (a project agent token moves any agent `next` step of any task).
What is wrong: the builder's session moves `build` → `review` by `next`, uploads a `review` with no findings to its own task, and lodge's `settle` moves the task to `done`; the rule that a session moves only out of its start step never applies, because the move is lodge's.
Cloud children hold the project token, so the "own step only" rule binds none of them.
Shown as `reported` (s-d0tvr8), so not a must-not breach, but section 8's guarantee is false.
Smallest change: a review upload settles a findings step only if it comes from a run started at that step and entry for the step's `acts` role (the run's role from its token or start); a project token moves or settles only when it names a live run of that task (step 2's own rule for reports); section 8 says what remains (a reviewer is not proven independent).

### I-11 · Any existing commit makes `committed` checked (B3, G1, section 8)

Handles: `plan:384` ("mark its own report checked by naming a commit it did not push: ... refuted"), `plan:701` (`commit` is `cat-file -e`), s-ecj6se, s-q4s548.
What is wrong: a session names any commit already in the repository (the tip of `main`) and `committed` shows checked.
The entry asks only for existence, so the plan is within s-ecj6se, but section 8's claim is false and the checklist shows a fact lodge did not confirm.
Smallest change: `commit` claims are confirmed only when the commit is reachable from the branch the same report names and not from `into` (or `main`); otherwise `unknown` "exists, not shown to be this task's"; or rewrite section 8 to say existence only.

### I-12 · An owner's go overrides `children_done` and `requires: checked` (A2, B2)

Handles: call 10 (`plan:253`, "a project owner may also give a go or send back at any step"), s-h4x7bx ("The parent waits at its build step until every child is done"), s-gnn2ha, step 2 call 3, `plan:652` (`moveOn`'s refusals list `gives` and checked items, silent on the go path).
What is wrong: an owner's go at `build` moves a plan on with children open; whether a go skips `requires: checked` is unsaid.
Smallest change: a go still requires `children_done` and every `requires: checked` item; it overrides only a findings threshold and `next`, recorded as basis `go`, with a test each.

### I-13 · `children_done` is labelled `checked` though the children's moves are reported (A2)

Handles: call 10 (`plan:255`, basis `checked` for children), `plan:652`, s-jqh7hf, s-d0tvr8, s-4na883.
What is wrong: a child reaches `done` on a session's review, basis `reported`; the parent's move then shows `checked`, so reported work is presented as confirmed one level up.
Smallest change: a `children_done` move takes the weakest basis among the children's last moves (`reported` unless every one is `checked` or `go`).

### I-14 · New events would move `heads.rev` and reject concurrent record writes (S1)

Handles: `ts/src/store/events.ts:102-103` (every event but `project` sets `heads.rev`), step 2 call 9 (work-item events do not move it, so they never reject a concurrent record write), `plan:239-242` (call 6 is silent).
What is wrong: a claim check after every report and a move after every review upload would bump the head and turn concurrent `lodge add` writes into conflicts.
Smallest change: call 6 says none of `workflow-set`, `task-placed`, `task-moved`, `claim-checked`, `process-set` moves `heads.rev`; S1 tests it.

## Minor

- M-1 · A1 · s-mrnqdh says each step names where it runs; `runs_on` defaults to absent and both defaults omit it (`plan:114`). Default it to `any-runner` and say so, or record why absent is allowed.
- M-2 · B2 · s-hke5m9's "on the plan's branch" is neither built nor listed as waiting (`plan:48`). Say it waits for step 6's code links (s-1csktg, s-1k9wbc).
- M-3 · C1 · A `start` waiting item builds s-r2k5t2's fallback, a step 4 entry; a child the planner creates may have no assignee, so the item reaches nobody (`plan:70`, `plan:848`). Name s-r2k5t2 as built early and send an unassigned item to the project owner.
- M-4 · C1 · The test "a task on `plan-review` listed as waiting on its person's go" (`plan:851`) names a findings step; use `mock` or `merge`.
- M-5 · all · Wrong cross-references a builder will follow: B1 "(one guard each, T-4)" should be T-1 (`plan:709`); B2 "T-6", "T-5", "T-7" should be T-4, T-1, T-2 (`plan:743-745`); B1 "(call 7)" should be call 18 (`plan:734`); "(call 22)" should be call 6 (`plan:776`); "(call 12, ...)" should be call 11 (`plan:804`); "(call 18, ...)" on the page has no matching call (`plan:861`); "s-…" should be s-an745k (`plan:778`).
- M-6 · A2 · `Move.skipped` (s-an745k, "a skipped step shows") is never defined; with explicit `then`, a pass from `plan-review` to `build` must not count `plan-fix` as skipped. Define it as steps before a placement's step that the task never entered (adoption, a workflow map).
- M-7 · B4 · The repository setting duplicates the export target's absolute-path rule (`ts/src/app/export-rules.ts:17`) and anticipates s-ts16f0 (step 6, a project's code views link its repositories). Reuse that check and name s-ts16f0 as the entry that replaces the setting.
- M-8 · defaults · Against CLAUDE.md's build process: after a plan fix lodge runs rechecks by `rechecker`, the default returns to `plan-review`; the preflight scan before build has no step. s-0tn1e8 settles both; list them in the report to the author as places where the default is not lodge's process (s-81kf9s).
- M-9 · section 10 · BUILDGATE-1 is gloss's rule; lodge's Codex rule is d-bc5jk7 (`plan:909`). Calls are recorded "before the first brief" (`plan:220`) and "after the waves" (`plan:911`); pick one.
- M-10 · F-3 · The defaults fit the current wording of s-0tn1e8 and s-hke5m9 ("advancing" names no target), so no spec edit is needed; as written (`plan:320`) the recommendation is a spec change the coordinator may not adopt (CLAUDE.md: "a ruling that changes what the spec says goes to the author"). Drop "gain the targets in their wording".
- M-11 · C3 · `HeldAct.id: string`, but held rows are found by `seq` (`ts/src/app/held.ts:15-23`, `ts/src/app/ports.ts:122`). Use `seq`.
- M-12 · W0 · `Projects.workflowsFor` is written in `ts/src/app/ports.ts`, absent from W0's Files (`plan:410`), and the gate cannot be green until the store implements it in S1. Add the file and a stub, or move the line to S1.
- M-13 · B2 · s-pyr5rx's reason "becomes a message in its thread"; no slice names the `writeMessage` call (T-5). Name it in B2's Files and tests.
- M-14 · B4 · CLAUDE.md escalates to the author at fix round 3; under call 15 the flag waits on her running `lodge task list --flagged`. Cheap either way; say in F-questions whether she wants it in her waiting list.
