# Second recheck of the step 5 plan, after fix round 2

Reviewer: Opus 5.5 (claude-opus-5-5), read-only, one agent, no subagents.
Plan: `2026-11-28-lodge-server-workflows.md` (1124 lines, cited `plan:N`).
Recheck answered: `2026-11-28-lodge-server-workflows/plan-recheck.md` (cited `r1:`).
Code: `server-tasks` at 96c58f8; step 2's plan `docs/superpowers/plans/done/2026-11-28-lodge-server-tasks.md` (cited `s2:N`).
Scope as dispatched: the recheck's findings, what round 2 newly wrote, and wave independence; nothing else re-reviewed.

## 1. Earlier findings

| Finding | State | Plan line, and what is left |
|---|---|---|
| r1 B-1 (decision) | closed | plan:353-355, call 31 (plan:442), Q1 plan:983. An agent decision with a `quote` passes: `quotes()` checks a quote only on a person's decision (`ts/src/core/check-state.ts:98-112`), `confirmableIds` lists it for her (`ts/src/core/confirmation.ts:16-34`), and `confirmDecisions` is person-only (`ts/src/app/confirm.ts:61`). One confirm path. |
| r1 B-1 (message) | partly | plan:356, Q1 plan:984. Before Confirm it reads as the agent's. Left: Confirm writes only `act-approved`, so a record-thread message (a tree file under `lodge/threads/`, `ts/src/core/threads.ts:23-30`) never reads as hers in the tree or the export (new I-1). |
| r1 I-1 | closed | plan:336, ruling 3 (plan:386), section 7 row (plan:490), P1 test `a_relayed_go_and_its_confirm_leave_the_head_alone`. |
| r1 I-2 | partly | table plan:315-325. Left: a child's go to `done` is "reversible" after its parent settled on it, and whether a reversal restores the entry or writes a new one is unsaid (new I-2, I-3). |
| r1 I-3 | closed | `StepMove.relayed` (plan:658), calls 10 and 13 (plan:417, 420). Left: the stored `basis` of a relayed go is `go`, so every reader must join the held state (M-3). |
| r1 I-4 | closed | reopen `hold` (plan:322, F-6 plan:468), applied as her, so `taskRefusal` (`ts/src/core/tasks.ts:114-118`) holds. Whether holding it is within her rule: section 4 below. |
| r1 I-5 | closed | plan:338-342, P1 plan:906, actor table plan:963-969. Left: `message` is in neither scope list (M-5). |
| r1 I-6 | partly | write side closed: `ProcessSettings` has no `acts` (plan:700-705), `setActs` refuses `FIXED_HOLD` (plan:850, 909). Left: the read side (no default rules declared; a kind absent from the stored row) and one `process-set` kind for both writers (new I-5). |
| r1 I-7 | closed | `StepPosition` (plan:108, 641). |
| r1 I-8 | partly | plan:344, S1 plan:849. Left: `reverse` passes `relayed` to ports that write nothing unless the row is `open`, so every Reverse is a no-op; handlers with two port writes lose the second (new I-4). |
| r1 I-9 | closed | P1 Files (plan:873). Left: `held()` answers only `open` rows (`ts/src/store/sqlite-store.ts:113-125`), so a flagged row leaves her list unless P1 widens it (M-6). |
| spec I-4 | closed | plan:161-162, plan:197. Left: whether a defaulted `then` counts as "a `then` names" (M-7). |
| spec I-9 | closed | call 27 (plan:437), C1 plan:1004, B2 test (plan:971). |
| spec I-10 | partly | call 26 (plan:434-436), R2 plan:929. The starter no longer names the role, but the starter receives the run's token, and a cloud session uploads with the project token (new I-6). |
| spec I-11 | partly | calls 11 and 29 (plan:418, 439), G1 plan:863, H1 plan:941. Left: `agent("lodge")` is what any token issued with role `lodge` is (new I-7); plans placed at adoption get no branch (M-8). |
| spec I-14, build I-1 | closed | as r1 I-1. |
| build I-9 | closed | section 7 (plan:486-503). Left: `ts/src/api/person.ts` gets a switch case per operation, not only a `fields` line, and new groups `held` and `workflow` are pinned in `ts/tests/cli/grammar.test.ts:164` and the help e2e, not in the table (M-9). |
| build I-11 | closed | P1 Files (plan:873). |
| build I-12 | partly | actor table plan:963-969. Left: its `next` row says a project token never starts a run in step 5, against s2:74 (new I-6). |
| build I-14 | closed | C1 plan:1003. |
| build I-16 | closed | the tour line is gone (grep finds only plan:391, 1078, 1105). |

Totals: 21 rows (B-1 split in two): 14 closed, 7 partly, 0 open.
New: 0 Blocking, 8 Important (I-1 to I-7, W-1), 10 Minor.

## 2. What round 2 newly wrote

- **The agent's decision with her quote:** sound, one confirm path (row above). Nothing shows it as hers before `confirm`: `decided_by` is the role, and the quote renders neutrally (`ts/src/core/views.ts:119-121`). The entry view drops the quote of a non-person decision (`ts/src/core/views.ts:66`), so "every view cites her quote" (plan:352) is not quite true there (Also seen).
- **The message `for` key:** before Confirm, nothing shows it as hers. After Confirm, nothing shows it as hers either: no slice says which reader joins the row's state, and for a record thread the tree and export cannot (new I-1). One confirm path per new message, the flagged row; old `HeldMessage` rows keep their approve path (plan:368), which is fine.
- **The reverse table:** two kinds are called reversible where others may already have acted (new I-2), and no kind says what entry a reversal writes (new I-3). `repository-change` names its after-state (checks `unknown`, moves `reported`, no task moves back), so that one is described.
- **`FIXED_HOLD` and `setActs`:** no write path sets a fixed kind to `at-once`. Import imports records and settings from a repository (`ts/src/api/person.ts:9`, `import` fields), not `process_settings`; the default workflow file has no act rules (plan:248-253, 286-291); rebuild replays only `process-set` events, which only `setActs` writes. The read side is open (new I-5).
- **The role from the step:** a starter cannot name the role, but it receives the run's token, and uploads from a cloud session come through the project token (new I-6).
- **The lodge-assigned branch with the recorded tip:** a sibling's earlier commit no longer counts (G1 plan:863, test plan:997). Left: the `agent("lodge")` identity is a token role (new I-7).
- **The one-transaction apply:** as written it breaks Reverse and multi-write handlers (new I-4).
- **The held-by-default set:** it grew by one, `reopen`. Reopen is caution, not a widening of the agent's own rights: it changes which step a task is at, as a send-back does, and confers no new right on any agent. Its only reason is step 2's store rule resting on s-pyr5rx (plan:322), the same entry Q1 already redrafts so that an agent's send-back stands at once (plan:985). `repository-change` is not held in this draft: it is `at-once` (plan:323) and F-5 recommends keeping it flagged. It is also not a widening of rights, but it decides what lodge's own `checked` reads, so the moves made on those checks stand after a reversal; F-5's cost omits that (M-2).

## 3. New findings

### I-1 · Important · Q1 (wave 2) · A confirmed message never reads as hers where it is recorded

Handles: plan:356 "Confirm on that row makes it read as hers"; plan:334 "Confirm marks it hers, a later mark that nothing waits on"; Q1 Files plan:982; record threads are tree files under `lodge/threads/` (`ts/src/core/threads.ts:23-30`), with message keys `by`, `when`, `where` (`ts/src/core/threads.ts:105`).
Confirm writes `act-approved` on the held row and nothing in the thread.
So in the tree, the export to her repository, and every session's thread read, a message she confirmed reads exactly as one she never saw (`by: planner`, `for: author`); and no slice says which reader joins the row's state even on the server.
For decisions the plan answers this with a record (the confirmation decision); for messages it has none.
Smallest change: Confirm on a flagged `message` row appends, in the `act-approved` transaction, a message `by` her in the same thread naming the confirmed message's number (as `confirmationDraft` does for a decision, `ts/src/core/confirmation.ts:54-75`); Q1's test `an_agents_message_in_her_name_is_the_agents_until_confirmed` also asserts the thread after Confirm.

### I-2 · Important · B2 (wave 2) · A child's go to `done` is offered as reversible after its parent has moved on it

Handles: plan:320 reversible "only while the task has no later move, run start, or upload"; plan:424 call 17 (a child's move to `done` settles the parent in its own transaction at once); plan:159 and plan:417 (nothing moves a plan past `children_done` with a child open).
The window counts only the task's own later events.
A relayed go that moves the last child to `done` settles the parent past `children_done` at once; reversing the child's go afterwards reopens the child under a parent that has left `children_done`, the state call 10 forbids, and nothing moves the parent back.
The same holds for a reversed relayed go whose move made a parent's `next` gate pass.
Smallest change: `reversible` also answers a reason when a move rests on the act (a parent's settle after it, recorded by `StepMove.relayed` or `claims`), and the table's `go` row says "or a move resting on it"; B2 test `reversing_a_childs_go_after_its_parent_settled_is_refused`.

### I-3 · Important · A2, B2 (waves 1, 2) · A reversal's entry is unsaid, and either reading leaves undescribed state

Handles: plan:320-321 "moves the task back to the step it left"; `StepMove.entry` and `StepPosition.entries` (plan:641-660); call 16 (a fix round is an entry count, plan:423); qualifying reviews are per entry (plan:154).
If the reversal is a new move, it is a new entry: a reversed send-back from `review` to `fix` leaves `fix` counted one round higher (a reversed send-back can raise the third-fix-round flag), and the task returns to `review` at a new entry where the reviews already uploaded no longer qualify; a reversed go returns to a step whose `gives` were uploaded at the old entry, so the next go is refused for a missing output (call 8).
If it restores `before`, `entries` goes down, which no apply function or call describes.
Smallest change: a reversal writes `step-moved` with `reverses: <seq>` that restores the stored `before` position (step, entry, and entries) and is not an entry (call 18 says so); A2's `flagsOf` and the review count read that; one test each in A2 and B2.

### I-4 · Important · S1, P1, B1, B2 (waves 1, 2) · The one-transaction rule makes Reverse a no-op and drops a handler's second write

Handles: plan:344 and S1 plan:849 ("appends `act-applied { held }` ... and writes nothing when that held row is no longer `open`"); `ActHandler.reverse(..., relayed: number)` (plan:768); B1 plan:953 (reversing `repository-change` is `Settings.set` and then `withdrawChecks`, which takes no `relayed`, plan:740); send-back writes a move and a reason message (call 22, plan:429; B2 plan:959).
1. Reverse runs on a `flagged` row, so every port write it makes with `relayed` set writes nothing, by the rule as written; and if it wrote, it would append `act-applied`, not `act-reversed`.
2. A handler with two port writes: the first appends `act-applied`, the row leaves `open`, and the second writes nothing (send-back's reason message, a repository reversal's withdrawal); without `relayed` on the second, it is a separate transaction and half-exists again.
3. Approving a held act appends `act-applied` in the effect's transaction and `act-approved` in another (plan:908); between them the row is whatever `act-applied` sets, so an approved act can show as flagged, the agent's, not yet confirmed.
Smallest change: the port argument is `relayed: { seq, event: "act-applied" | "act-approved" | "act-reversed", from: "open" | "flagged" } | null` and the adapter appends that event and moves the row from `from` in the effect's transaction; a handler's `apply` and `reverse` each make exactly one port write (send-back's reason goes into `Positions.move`'s transaction; `withdrawChecks` becomes part of the reversing `Settings.set`); S1 test `a_reversal_and_its_act_reversed_are_one_transaction`.

### I-5 · Important · W0, S1, P1 (wave 0, 1) · The fixed hold rules are guarded on write only

Handles: W0 declares `ActRules` and `FIXED_HOLD` but no default rules (plan:698-706); defaults exist only as the table's prose (plan:315-325); `Settings.acts(project)` (plan:749) with no row before any `rules-set`; one event kind `process-set` for both `Settings.set` and `setActs` (plan:490); S1's refusal is in `setActs` (plan:850).
Nothing says what `acts` answers for a project with no row, or for a kind absent from a stored row (a row written before a kind exists), or whether a `process-set` from `Settings.set` replaces the row's `acts`.
If a builder reads `rules[kind] === "hold"`, absent is `at-once`, and a workflow change applies at once; each slice builder will pick its own default.
Smallest change: W0 adds `DEFAULT_ACT_RULES: ActRules` (the table's column) and `ruleFor(rules, kind)`, answering `hold` for `FIXED_HOLD` whatever is stored and for any kind absent; `relay` reads only `ruleFor`; settings and act rules are two event kinds (`process-set`, `act-rules-set`) or two fields applied apart; S1 test `a_project_with_no_rules_holds_a_workflow_change`.

### I-6 · Important · R1, R2, call 26, section 9 (security) · A session can still pass its own review

Handles: call 26 (plan:434-435) "the starter names no role, so no token holder makes itself reviewer" and "in step 5 only a person starts runs (call 25)"; section 9 plan:531; actor table plan:969 (a project token never starts a run in step 5); s2:74 (a session token is "minted by `session start` from the person or a project token"); s2:98 (start "answers the session ID and its token"); s2:76 (a report is accepted with "a project token naming a live session", since a cloud session holds only its project token); R1 plan:922 says the upload stores "run with its role, step, and entry" without saying how the run is known.
1. A starter receives the started run's token, so whoever starts the reviewer run is the reviewer. If a project token starts runs (s2:74), every cloud session can start a `review` run on its own task and upload a clean review with that run's token.
2. If uploads, like reports, accept a project token naming a live run, every cloud session (all hold the one project token) uploads as any live reviewer run; if they do not, no cloud review ever qualifies and the default flows stop at every review step.
The cost is bounded: merge still needs her go (s-xy6qte), but a child moves `review` to `done` on its own builder's review.
Not sure, verify against slice B as built: whether `mayStart` refuses a project token too (plan:116 reads it so; s2:74 says a project token mints sessions).
Smallest change: R1 says the uploader's run is the session of a session token, or the run a project token names; section 9 and call 26 say what is not proven (a run named by a project token, or started by an agent, may be anyone holding the token); and a question to her, F-7: does a review from a run an agent started, or named by a project token, move a task, or only show as reported.

### I-7 · Important · H1, call 29, call 17 (security) · `agent("lodge")` is any token issued with role `lodge`

Handles: H1 plan:941 (`taskRefusal` lets only `agent("lodge")` change a branch); call 17 plan:424 and plan:357 (lodge's moves carry `agent("lodge")`); `token-issue` accepts any role matching the project-name pattern (`ts/src/api/tokens.ts:21-22`), and `Actor` is `agent(role)` (`ts/src/app/ports.ts:105-114`).
A token issued with role `lodge` names any task's branch, and its writes read as lodge's own moves; "no agent can name it" (call 29) and section 9's `committed` claim rest on that name.
Smallest change: `token-issue` refuses role `lodge` (and the workflow check refuses `lodge` as an agent role name in `start`), in H1, with a test; or lodge's own writes use an actor no token can carry.

### Minor

- M-1 · F-6 · plan:468-470 · The recommendation holds reopen against her rule (only widening acts held) for a reason Q1 already removes for send-back (s-pyr5rx redraft, plan:985). Recommend `at-once`, with B2 letting `taskRefusal` (`ts/src/core/tasks.ts:114-118`) accept a reopen carrying `relayed`, and the s-pyr5rx redraft covering reopen; each held reopen costs her a confirmation.
- M-2 · F-5 · plan:465-467 · Its cost omits that moves made on checks under the wrong repository stand after a reversal (plan:323 "no task moves back by itself"), including past a `requires: checked` step.
- M-3 · W0, A2, B2, C2 · plan:654, 658 · A relayed go is stored with `basis: "go"` and the effective basis needs the held row's state; name one function (for example `effectiveBasis(move, held)` in `app`) that every reader uses, so the four readers do not each join it (SAME-1). A parent's stored `reported` basis from a then-unconfirmed child go stays `reported` after the child's go is confirmed; say so.
- M-4 · section 4 · plan:325 · A Reverse on a message is her act through her passkey, but the withdrawal is written "by the agent, for her"; write it `by` her.
- M-5 · P1 · plan:340-341 · `message` is in neither the task-scoped nor the project-scoped refusal list; a work-item thread message from a session token should go through `ownTask` like a direct write (s2:75).
- M-6 · P1 · `held()` selects `state = 'open'` (`ts/src/store/sqlite-store.ts:118`) and `authorised` finds the row through it (`ts/src/app/held.ts:12-25`); P1 says `held()` answers `open` and `flagged` rows, and that `act-approved` on a flagged row does not reuse `settleHold`'s `open` guard (`ts/src/store/events.ts:50-64`).
- M-7 · A1 · plan:161 · Say that a defaulted `then` (the next step in the list) counts as naming that step, or a step before a fix step with no explicit `then` makes it an ordinary step.
- M-8 · call 29, B1 · plan:439 · A plan placed by adoption (`SqliteWorkflows.set`'s map) gets no branch, since only `placeOnCreate` assigns it; say B1's adoption assigns `lodge/<plan id>` too.
- M-9 · section 7 · plan:494 · `ts/src/api/person.ts` gains a switch case per operation (`ts/src/api/person.ts:40` on), and P1 and H1 both add one in wave 1; new groups `held` and `workflow` change the pins at `ts/tests/cli/grammar.test.ts:164` and `ts/tests/e2e/help-lists-every-command.test.ts`, missing from the table.
- M-10 · Q1 · plan:982 · Q1's Files omit `ts/src/app/threads.ts` (`writeMessage`, imported at `ts/src/app/held.ts:6`) and the store port for the thread write that must take `relayed`.

## 4. Wave independence and shared files

### W-1 · Important · wave 1 · Five same-wave links

- S1 needs P1: S1 appends `act-applied` and reads the held row's state (plan:849, test plan:851), but the kind, its apply function, and the states are P1's (plan:873 `act-events.ts`, section 7 plan:490).
- P1 needs S1: P1's test `rules_set_refuses_workflow_change_at_once_even_for_the_person` (plan:910) tests a refusal that lives in S1's `setActs` (plan:850, 909); against a fake it proves nothing.
- R1 needs R2: the upload stores the uploader run's role, step, and entry (plan:922), which R2 records at the run's start (plan:929).
- S1 needs H1: `placeOnCreate` (S1, plan:847) assigns `lodge/<plan id>` (H1 plan:943) through H1's `branch` change (plan:941).
- R2 needs H1: R2 stamps the tip of the task's branch (plan:931), and `Task.branch` is H1's (plan:941).
Smallest change: W0 adds `Task.branch` with the `branch` change shape, the five act event kind names with a store helper that appends one in a given transaction (I-4's argument), `DEFAULT_ACT_RULES` and `ruleFor` (I-5), and the run's `{ role, step, entry }` fields; or R1 moves to wave 2.

### Shared files after the round

- Wave 2: `ts/src/main.ts` (B1, B2), `ts/src/api/acts.ts` (B1, B2, Q1), `ts/src/api/operations.ts` (B1, B4), `grammar-tasks.ts` and `tasks.ts` (B2, B4) are each one line or entry per slice as section 7 now says; no conflict beyond unions.
- Wave 3: `ts/src/cli/tasks.ts` (B3 a case, C2 one call) and `ts/src/main.ts` (B3) are unions.
- Wave 1: `ts/src/api/person.ts` (P1, H1) is more than a line (M-9); `ts/src/store/events.ts` (S1, P1) is a union.
- No two slices of one wave edit the same function otherwise.

## Also seen

- If an at-once act's `apply` fails, its row stays `open` (plan:345), so a failed at-once act becomes a held item that waits on her, costing the time her rule avoids; `heldCounts` will count it as a held act. Say whether it is instead refused with nothing written.
- Reversing `repository-change` compares the whole `ProcessSettings` with `after` (plan:346), so any later `settings-change` (silent time) answers `Conflict` for good; and checks run under later settings versions against the same wrong repository are not withdrawn (`withdrawChecks(project, settings)` takes one version, plan:740).
- B1's one `settings` command carries repository and silent time (plan:950); if the `settings-change` handler's `check` does not refuse repository fields, a project that holds `repository-change` is bypassed through `settings-change`.
- The entry view hides the quote of a non-person decision (`ts/src/core/views.ts:66`), so an agent's decision with her quote shows no quote at level 1.
- R2's tip stamp reads `ApiOptions.facts`, which B3 fills in wave 3 (plan:994), so runs started on merged trees of waves 1 and 2 stamp `null`; harmless if nothing is deployed between waves.
