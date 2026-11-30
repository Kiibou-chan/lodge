# Recheck of the step 5 plan after fix round 1

Reviewer: Opus 5.5 (claude-opus-5-5), read-only, one agent, no subagents.
Plan: `2026-11-28-lodge-server-workflows.md` (1000 lines, cited `plan:N`).
Reviews answered: `2026-11-28-lodge-server-workflows/plan-review-spec.md` (spec), `2026-11-28-lodge-server-workflows/plan-review-build.md` (build).
Code: `server-tasks` at b55a4b2 (integrator merging; paths cited as read during this recheck).
Spec read through `lodge show` (s-pyr5rx, s-yenn11, s-xy6qte, s-3ysqhz, s-hke5m9).

Totals: 37 earlier Blocking and Important findings: 26 closed, 11 partly, 0 open.
New: 1 Blocking, 9 Important, 12 Minor.

## 1. Earlier findings

| Finding | State | Plan line that closes it, and what is left |
|---|---|---|
| spec B-1 | closed | plan:885 "An agent's `set`, `adopt`, and `settings` go through `relay`"; plan:303-310 kinds and handlers. Left: what `presentHeld` shows per act (document text, map, path) is unsaid (Also seen). |
| spec B-2 | closed | plan:816 "nothing answers `refuted` (coordinator's ruling 2)"; plan:814 `pushed` reads `refs/remotes/<remote>/<branch>`. |
| spec I-1 | closed | plan:111 (G-1: `run-*`, `runs`, `agent(role, session)`, `ownTask`, `session-steps`). |
| spec I-2 | closed | plan:865 "Every `run-reported` and usage event body gains `step` and `entry`"; plan:395 call 14. |
| spec I-3 | closed | plan:146 "a run started on the task for the step `then` names moves the task there". |
| spec I-4 | partly | plan:155 edge rule. Left: "`on_fail` names a fix step" is always true, since plan:157 defines a fix step as one some `on_fail` names, so any step can become a back-pointing "fix step" (new M-2). |
| spec I-5 | closed | plan:154, plan:402 "any step at or before the current one". |
| spec I-6 | closed | plan:148-149 (every qualifying review, `reviews: N`, one above the threshold fails). |
| spec I-7 | closed | plan:857 (R1: the upload stores findings and uploader; an unparsable review refused). |
| spec I-8 | closed | plan:398 call 17 "after a child's move to `done`"; plan:390 call 9 writes `task-done` with the move. |
| spec I-9 | partly | plan:410 "refuses a child's start while its parent is not at `build` or an earlier sibling is not `done`". Left: names the step `build` rather than the parent's `children_done` step, and C1's `start` waiting item (plan:927-929) is not gated the same way (new M-6). |
| spec I-10 | partly | plan:408 call 26 "an uploader qualifies if it is a person, or a run started at this step and entry whose role is the step's `acts`". Left: nothing says where a run's role comes from (R2, plan:864 "records it with the role"). If the starter names it, any project-token holder (every cloud session, s-51ab7j) starts a `reviewer` run at `review`, which also passes the `next` gate (plan:147), and uploads a clean review of its own build. Section 9 no longer says a reviewer is not proven independent. Smallest change: R2: a run's role is the role of the token that starts it (`token-issue` takes `role`, `ts/src/api/person.ts:11`), never a start argument; section 9 states what remains. |
| spec I-11 | partly | plan:392 call 11 and plan:813 (`commitOn`: on the task's branch, not on the base). Left: children share their plan's branch (plan:412, s-hke5m9), so child 2 names child 1's commit and `committed` is confirmed; and an agent names its own task's branch at once (`branch-change`, plan:311), so it can point at any branch holding a commit not on `main`. Smallest change: R2 stamps the branch tip at the run's start, and `commitOn` also requires the commit not to be an ancestor of that tip; section 9 says "made on this branch after the step was entered", no more. |
| spec I-12 | closed | plan:153 "it never moves a `plan` past `children_done` with a child open, nor past an unconfirmed `requires: checked` item". |
| spec I-13 | closed | plan:151 weakest basis among the children. Left: order of `checked` and `go` unsaid (new M-11). |
| spec I-14 | partly | plan:365 ruling 3 for the listed kinds. Left: every relayed act writes `held` and `approved`/`declined`, which move `heads.rev` (new I-1 below). |
| build B-1 | closed | plan:98 exact-kind map; plan:365 "none starts with `task-` but `task-branch`"; kinds renamed `step-placed`, `step-moved` (plan:456). |
| build B-2 | closed | plan:541-547 imports `TaskKind` and `TaskState` from `./tasks.ts`. (But `Placement` collides, new I-7.) |
| build B-3 | closed | plan:731-742 (`ApiOptions.workflow?`, `facts?`, no `Projects` change). |
| build B-4 | closed | plan:848-859 (R1). |
| build B-5 | closed | plan:323 `relay`, plan:885. Left: wave 2 and 3 slices have no "Reached by" line though plan:513 says each has one (new M-10); D1 does not set the repository through the relay as the review asked (Also seen). |
| build I-1 | partly | as spec I-14 (new I-1). |
| build I-2 | closed | plan:111. |
| build I-3 | closed | plan:395 "one series per `(run, claudeSession)`". |
| build I-4 | closed | plan:520 (W0 moves `TokenCounts` and `Usage` into `core`). |
| build I-5 | closed | plan:390 call 9. (Its consequence for a relayed reopen is new I-4.) |
| build I-6 | closed | plan:522-539 `writeTaskChange`, plan:798-799, plan:872. |
| build I-7 | closed | plan:606-607, plan:399 call 18. |
| build I-8 | closed | plan:480 `step_positions` keyed by `(project, task)`. |
| build I-9 | partly | plan:454-468 registrations. Left: B2 (`go`, `back`) and B4 (`usage`, `flags`) both add whole verbs to `ts/src/cli/grammar-tasks.ts` (148 lines today) and dispatch cases to `ts/src/cli/tasks.ts` in wave 2, which are blocks, not one line, and six verbs bring the grammar file near 300; `ts/src/main.ts` (B1 fills `workflow`, B2 wires the real `StartGate`, B3 fills `facts`) is not in the table (new M-5). |
| build I-10 | closed | plan:510 waves (B3 to wave 3, C3 folded into P1, reopen into B2). New same-wave link A1 to A2 (new M-1). |
| build I-11 | partly | plan:821-845 (`relay` agent operation, `HeldAct` keyed by `seq`, one `approve`). Left: `ts/src/app/waiting-across.ts` is not in P1's Files (new I-9). |
| build I-12 | partly | plan:893-899 actor table. Left: the agent column does not separate a session token on its own task from one on another (new I-5), and the run's role (spec I-10 above). |
| build I-13 | closed | plan:813-816. |
| build I-14 | partly | plan:927 `WaitingItem` with `answers`. Left: `waitingOf` is built from a `Wiring`, which holds no workflows or positions (`ts/src/app/waiting-across.ts:137-149`); C1 does not say how its source gets them (new M-12). |
| build I-15 | closed | plan:473. |
| build I-16 | partly | plan:370 ruling 7. Left: plan:930 "The tour screenshot of the page, light and dark, is looked at before merge" puts back what lodge has no tooling for (new M-4). |

## 2. The held-or-flagged design (AU-1, slice Q1)

- One mechanism for acts: yes, for the task, workflow, and settings acts (one `held` row by `seq`, one `approve`/`decline`, one `presentHeld`, `ts/src/app/held.ts:12-62`).
  Not for decisions: Q1 makes the held row's Confirm a second way to confirm a decision beside the existing `confirm` operation (`ts/src/api/person.ts:16`, `ts/src/core/confirmation.ts:55-75`) and "decision to confirm" item (new B-1).
- Widening without a held act: through `settings-change` (at once) or her own `settings-set`, since `Settings.set` takes the whole `ProcessSettings` including `acts` (plan:705, plan:663) and only the `rules-change` check refuses (new I-6).
  Not through reversal (decline is person-only, `ts/src/app/held.ts:22-23`), not through import (`import` is a person operation importing records, `ts/src/api/person.ts:9`), not through a project setting (`process_settings` is its own table, plan:482), not through the workflow (held).
  The start rules bind nothing until step 4 (call 25), so holding their change protects a rule nobody enforces yet (Also seen).
- Reversible: undefined per kind, and false for several once others acted (new I-2).
- Read as hers before confirming: yes for a decision (`decided_by` her, new B-1), for a thread message unless Q1 names a key (new B-1), and for a relayed go stored as basis `go` and ranked as a person's go up one level (new I-3).
- Replay of existing `held` events: correct as written (plan:485; `ts/src/store/sqlite-store.ts` reads the body as `HeldDraft`), provided `status` is a projection field set by `act-applied`, not part of the `held` body (new M-7).
- The two security findings under "acts at once": both partly (spec I-10, I-11 rows above); also a session token can relay acts on any task (new I-5), and a planner session can relay a go at `merge` and so move its own plan to `done` at once (Also seen; F-4 covers only step 6's merge).

## 3. New findings

### B-1 · Blocking · Q1 (wave 2) · A flagged decision in her name has no record form that is the agent's, and a second confirm path

Handles: plan:911 "written at once as the agent's, `for` the person, citing her words"; plan:333-335; plan:414 call 31.
`DECISION_KEYS` has no `for` key and `checkKeys` refuses any other (`ts/src/core/headers.ts:33-52`); `decided_by` is immutable (`ts/src/core/check-immutable.ts:15`).
So a decision written at once either says `decided_by: <her>` with her quote, which is what her own decision looks like in the tree, in the export to her repository, and to every session reading it, before she confirms (against AU-1 point 2 and s-yenn11 "until approval it is not a current decision"); or it says the agent, and can never read as hers in the record after she confirms.
Confirming through the held row's `approved` event writes nothing to the tree, beside the existing `confirm` operation that writes a confirmation record (`ts/src/core/confirmation.ts:55-75`), so one decision has two ways to be confirmed (SAME-1).
A thread message has the same gap: Q1 does not say whose name is in the message's `by`.
Smallest change: Q1 records the decision as the agent's own (`decided_by` its role, her words as `quote`), which already lands in her "decision to confirm" list; Confirm is the existing `confirm` operation, Reverse a replacing decision; no held row for `decision` (call 31 reversed, `decision` dropped from `ActKind` or mapped to this).
A message is written `by` the agent with a new optional key `for: <person>` (old rows stay readable, `ts/src/core/threads.ts` `readMessage`), with its flagged row.
Not sure, verify: that a decision with an agent role in `decided_by` and a `quote` passes the checks (`ts/src/core/people.ts:4-7` suggest it does).

### I-1 · Important · P1, ruling 3 (wave 1) · Relayed acts move `heads.rev`

Handles: plan:325 "Then the `held` row is written", plan:365, plan:456 (only `act-applied`, `act-reversed` join the map); `ts/src/store/events.ts:84-102` (`held`, `approved`, `declined` in the switch) and the tail bump at `ts/src/store/events.ts:114`; only `work-approved` sits in `WORK_ITEM_EVENTS` (`ts/src/store/events.ts:44-48`).
Every at-once go, send-back, message, and every Confirm writes a kind that moves the head, so a concurrent `lodge add` is rejected after a task move it did not cause, the cost ruling 3 names.
Smallest change: a held act is written as `act-held` and settled by `act-approved` and `act-declined`, all in `WORK_ITEM_EVENTS` (as slice T did with `work-approved`); P1's head test covers a relayed go and its Confirm.

### I-2 · Important · P1, section 4 (wave 1) · "Reversible" is undefined per act and false for several

Handles: plan:319 "reversible there", plan:327 (Conflict when anything changed), plan:436 (F-5 "a reversal re-checks").
- `go`, `send-back`, `reopen`: reversible only until the next move. In the default flows the next move is the next run's start (plan:146), so after it Reverse answers Conflict for good and nothing tells her to send back instead.
- `decision`, `message`: a replacing decision or a withdrawal is written, but sessions that read the first one have acted on it.
- `repository-change`, `branch-change`: `claim_checks` confirmed against the other repository or branch stay `confirmed`, and a `requires: checked` move made on them stands; no slice re-checks on reversal (B1 and B3 are silent).
Smallest change: a table in section 4 giving, per act kind, what Reverse does and when it answers Conflict; her list item says "no longer reversible: send back instead" once a later event exists; reversing `repository-change` or `branch-change` turns the claim checks made under it to `unknown` ("checked against a reversed setting").

### I-3 · Important · A2, C2, F-4 · An unconfirmed relayed go is stored as a person's go

Handles: plan:394 call 13 ("a relayed go once confirmed, shown as relayed until then"), plan:601 (`Basis = "go" | "reported" | "checked"`), plan:610-620 (`Move` has no link to the held row), plan:151 and plan:391 (weakest basis, `go` above `reported`), plan:935 (C2 "the agent, for P").
Nothing on a move says it was relayed, so the `children_done` move of a parent whose child moved on a relayed go shows basis `go`, a person's go one level up before she confirmed; C2 and step 6 (F-4) have no field to read.
Smallest change: `Move` gains `relayed: number | null` (the held `seq`); in the weakest-basis rule an unconfirmed relayed go ranks as `reported`.

### I-4 · Important · B2, W0 · A relayed reopen is refused by step 2's store

Handles: plan:308 (`reopen` at once), plan:332 (events carry the agent as actor), plan:390 (call 9 writes `task-reopened` in the move's transaction), plan:522 (`writeTaskChange` is `SqliteTasks.change`'s body unchanged); `ts/src/core/tasks.ts:113-117` "only a person sends a task back; an agent token cannot reopen a task", applied in the store for every port (`ts/src/store/tasks.ts`, commit b55a4b2), resting on s-pyr5rx "A person ... sends it back".
Every flagged reopen therefore fails in `taskRefusal`.
Also unsaid: which actor a held act's `apply` writes with after her approval (she, or the agent), and which actor lodge's own settle moves carry (`Actor` is person or agent only, `ts/src/app/ports.ts:105-107`).
Smallest change: `reopen` defaults to `hold` and is applied as her after approval (approval is her confirmation), or the coordinator drafts the change to s-pyr5rx for the author before B2; name the actor of lodge's settles (for example `agent("lodge")`) in call 17.

### I-5 · Important · P1, B2 (security) · A session token relays acts on any task

Handles: plan:323 (`relay` is one agent operation), plan:459, plan:895; step 2 call 10 (a session token's work-item writes are limited to its own task), `ownTask` named only in plan:111.
Nothing has `relay` call `ownTask`, so a builder's session relays a go, send-back, reopen, or branch change on any task of the project, a plan's `merge` go included, and a workflow or settings act.
Smallest change: `relay` calls `ownTask(actor, task)` for task-scoped acts and refuses project-scoped acts (workflow, settings, rules) to a session token; one test each.

### I-6 · Important · S1, B1, P1 · The fixed hold rules can be written by a settings change

Handles: plan:297 (only the `rules-change` check refuses `at-once` for the three), plan:310 (`settings-change` at once), plan:663 and plan:705 (`Settings.set` takes the whole `ProcessSettings`, `acts` included), plan:460 (her `settings-set`).
An at-once `settings-change` or `repository-change` whose payload carries `acts`, or her own `settings-set`, writes `workflow-change: at-once` without that check, after which an agent changes the workflow and the start rules at once.
Smallest change: `Settings.set` takes the settings without `acts`, `setActs` is called only by the `rules-change` handler, and S1's store refuses `at-once` for the three fixed kinds whoever writes (so replay and her own operation hold it too).

### I-7 · Important · W0 (wave 0) · `Placement` is already a `#core` name

Handles: plan:602; `ts/src/core/order.ts:6` (`Placement { id; depth; under }`), re-exported by name with `@public` at `ts/src/core/index.ts:52-58`.
A named export shadows `export *` without an error, so W0's gate passes and every wave 1 slice importing `Placement` from `#core` gets the outline type and fails, each builder working round it differently.
Smallest change: rename W0's type to `StepPlacement` (or `Position`) in W0, A2, S1, and the ports.

### I-8 · Important · P1 (wave 1) · A flagged act can half-exist

Handles: plan:325-326 ("so a flagged act never half-exists"); the handler's `apply` writes through ports that open their own transactions (`Positions.move`, plan:697; `SqliteTasks.change`, `ts/src/store/tasks.ts:46`).
The held row, the effect, and `act-applied` are three writes; a failure after the effect and before `act-applied` leaves the effect current and the row `held`, so a later approve applies it again (a message written twice; a go caught only if the re-check happens to refuse).
Smallest change: `act-applied` is appended in the effect's own transaction (ports take the transaction, or `apply` returns the events and P1 appends them with `act-applied`).

### I-9 · Important · P1 (wave 1) · Her list draws a held act as a blank add

Handles: `ts/src/app/waiting-across.ts:63-93` (`heldItem` treats every non-message row as an add: question from draft titles, `about: null`); P1's Files (plan:822) omit `waiting-across.ts`; C1 (plan:927) adds only `go`, `start`, `flag`.
From wave 1 to the end, a held or flagged act shows in her waiting list with an empty question, no task, and no flagged label, the place AU-1 says flagged acts are "shown in her list as done and not yet confirmed".
Smallest change: P1's Files add `ts/src/app/waiting-across.ts` with an act branch (question from `presentHeld`, about the task, the status), with a test.

### Minor

- M-1 · A1, A2 (wave 1) · plan:761 "Reached by: ... A2's tests" makes A2's tests need A1 in the same wave. A2's tests build `Workflow` literals; drop A2 from A1's line.
- M-2 · A1 · plan:155,157 · "`on_fail` names a fix step" is vacuous (a fix step is any step an `on_fail` names), so a forward `on_fail` turns any step into one whose `then` may point back. Require an `on_fail` to name a step after its own that no `then` reaches, or an earlier step; a fix step's `then` names a step at or before the step whose `on_fail` names it.
- M-3 · defaults · plan:220-222, 232-234, 267-269 · `plan-fix` and `fix` give nothing, and the `next` gate checks only `gives`, so a reviewer's run can start, moving the task on, before any fix is uploaded. `plan-fix` gives `[plan]`, `fix` gives `[report]`.
- M-4 · C1 · plan:930 · the tour screenshot is back; lodge has no tour (build I-16, ruling 7). Drop the line.
- M-5 · section 7 · `ts/src/main.ts` (B1, B2, B3) and C2's `task show` output in `ts/src/cli/tasks.ts` (beside B3 in wave 3) are not in the shared-file table; B2's and B4's verbs are blocks, not lines. One `task-verbs-<slice>.ts` per slice spread into `TASKS`, as build I-9 asked.
- M-6 · call 27, C1 · plan:410 names `build`; say the parent's `children_done` step, and gate C1's `start` item for a child the same way.
- M-7 · P1 · plan:321, 447 · "status in the JSON body" is ambiguous; say `status` is set on the projection row by `act-applied`'s apply and never stored in the `held` event, or a failed apply replays as flagged.
- M-8 · section 8 · plan:487 · a run stored before R2 has no start step to credit; count its usage as unstamped only, or name the source of the step.
- M-9 · Q1 · plan:912 · the entries to redraft omit s-pyr5rx ("A person moves a task on with a go, or sends it back"), which B2's at-once relayed go and send-back also change (and I-4's reopen).
- M-10 · section 10 · plan:880-936 · B1, B2, B4, Q1, B3, C1, and C2 have no "Reached by" line, against plan:513; B1 also reaches A2's `mayStart`.
- M-11 · A2 · plan:151, 391 · the order of `checked` and `go` in "weakest basis" is unsaid; a mix of both has no answer.
- M-12 · C1 · `waitingOf` builds a project's items from a `Wiring` (`ts/src/app/waiting-across.ts:137-149`) with no workflows or positions; C1 names how the source gets them.

## 4. Wave independence

- Same wave: only A1 to A2 (M-1). B2 to B3, B1's reopen, and C2 to C3 are resolved (build I-10).
- Shared files that are conflicts, not registrations: `ts/src/cli/grammar-tasks.ts` and `ts/src/cli/tasks.ts` in wave 2 (B2, B4) and wave 3 (B3, C2); `ts/src/main.ts` in wave 2 (B1, B2) unlisted (M-5).
- `ACT_HANDLERS` (B1, B2, Q1 in wave 2) is one entry each, a union.

## Also seen

- W0 item 2 (plan:520) moves `Usage` from `ts/src/hook/usage.ts`, but step 2's slice B moves those types into `app` first (step 2 plan line 99); W0's diff (plan:88) will find the source in `app`.
- Under F-1 (local clone, no fetch), a cloud child's commits are absent from the server's clone, so `committed` and `pushed` answer `unknown` in the normal flow and a `requires: checked` step never moves without a go; worth a line in F-1's cost.
- The start rules bind nothing until step 4 (call 25), so the held `start-rules-change` guards an unenforced rule in step 5; the counts are the only signal.
- A planner session can relay a go at `merge` at once and move its own plan to `done` (with `task-done`); F-4 covers step 6's merge only, not the done state in step 5.
- `presentHeld`'s content per act (document text, map, path, before and after) is unspecified (spec B-1's smallest change asked for it).
- D1 does not set the repository through the relay as build B-5's fix asked.
- Size: `ts/src/api/page.js` is 264 lines before P1 and C1 add to it; `ts/src/app/waiting-across.ts` 182 before step 2's E and C1's three kinds; `ts/src/cli/grammar-tasks.ts` 148 before six verbs.
- `heldCounts` minutes for a flagged row (waiting on nothing) need a definition: time to Confirm, or excluded.
- Her own `workflow-set`, `workflow-adopt`, and `settings-set` person operations (plan:460) have no form on the page and the command cannot carry her, so in practice she reaches them only by approving a relay; fine, but the plan says "every act is reachable" as if both routes were.
- A workflow change's map may send a task to `done`; whether that also settles the parent (call 17 hooks B2's moves) is unsaid.
