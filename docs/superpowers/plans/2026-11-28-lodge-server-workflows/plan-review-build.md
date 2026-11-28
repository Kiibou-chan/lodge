# Review of the step 5 plan draft, build angle

Plan under review: `2026-11-28-lodge-server-workflows.md` (914 lines).
Code read: `server-tasks` at 9a61ef0, slice worktrees `server-tasks-a` (with its uncommitted edits), `-t`, `-u` (merged), `-w`.
Model: Opus 5.5 (claude-opus-5-5).
Handles: `plan:N` is a line of the draft; `A:`, `T:`, `W:` prefix a path in that slice worktree; bare paths are in `server-tasks`.

## Blocking

### B-1 · Blocking · S1, B1, B2 (waves 1 and 2) · `task-placed` and `task-moved` are swallowed by slice A's task apply

`A:ts/src/store/task-events.ts:5,23`: `applyTaskEvent` claims every event whose kind starts with `task-`, parses the body as a `TaskChange` and folds it through `changedTask`; `A:ts/src/store/events.ts:43,48` runs it before any other case.
The plan's kinds `task-placed` and `task-moved` (plan:240, plan:680-682) start with `task-` and have a `task` field, not `id`, so they never reach `applyWorkflowEvent`: `taskRow(tx, project, undefined)` and `changedTask` with an unknown `change` either throw or write a corrupt task row.
Fix: rename the two kinds so they share no prefix with step 2 (`step-placed`, `step-moved`), in call 6, section 7, S1's bodies, and section 8; and add to S1's tests one asserting that a placement leaves the `tasks` row byte-identical.

### B-2 · Blocking · W0 (wave 0) · `TaskKind` is exported twice from `#core`

`A:ts/src/core/tasks.ts:3-4` exports `TaskKind` (a const object and a type) and `A:ts/src/core/index.ts:80` re-exports it with `export *`; W0's `core/workflow.ts` exports `type TaskKind` and `TASK_KINDS` again (plan:414-415).
Adding `workflow.ts` to the front door is TS2308 (two `export *` with one name), so W0's gate cannot be green, and a different spelling would be a second definition of one concept.
Fix: W0 imports `TaskKind` from `./tasks.ts` and drops `TASK_KINDS`; likewise use step 2's `TaskState.DONE` (`A:ts/src/core/tasks.ts:5`) rather than a second `DONE` constant, or say why the step name `done` is distinct from the state.

### B-3 · Blocking · W0 (wave 0), S1, B1 (waves 1 and 2) · `Projects.workflowsFor` breaks every `Projects` implementation, and step 2 does not use that pattern

W0 adds `workflowsFor` to `Projects` (plan:578), "implemented by S1"; but `Projects` is implemented by `ts/src/store/projects.ts:24` and by a test double in `ts/tests/app/exporting.test.ts`, so W0's tree fails `tsc` until S1 lands, contradicting W0's Done (plan:580).
Step 2 also took the other road: slice A put its port beside the others as `ApiOptions.tasks: Tasks` (`A:ts/src/api/options.ts:24`, `A:ts/src/main.ts:95`), with `project` as an argument of each method (`A:ts/src/app/tasks.ts:6-11`), not a per-project object from `Projects`.
Fix: W0 declares `Workflows` with `project` as each method's first argument (or a factory type) and adds `readonly workflows: Workflows` and `readonly facts: RepositoryFacts` to `ApiOptions` with no change to `Projects`; S1 wires `new SqliteWorkflows(database, clock)` in `main.ts` and the test option builders; this is the shape B1 to C3 then build against.

### B-4 · Blocking · B2 (wave 2) · No slice puts findings on a review upload

Call 9 (plan:249-251) makes findings a field of a `review` upload, and B2 consumes "step 2's artefacts with versions and `parseFindings` (T-6)" (plan:745), but nothing in step 2 builds `parseFindings` or a findings field (step 2 plan, slice C and call 14: the projection holds name, kind, version, size, SHA-256, media type, who, when, seq; no findings), and no step 5 slice lists the upload operation, its argument check, the artefact projection, or `lodge artefact add --findings` in its Files.
Without it `Evidence.review.findings` is always `null`, which "never passes a threshold" (plan:249), so every review step sends the task to its fix step forever.
Fix: a slice in wave 1 or 2 (B2 is the natural owner, or a new small slice R1 in wave 1) with Files: step 2's artefact upload in `app` (a `findings` argument, required for kind `review`, parsed by A2's `findings.ts`), the artefact projection row (findings kept beside the version), the API field list, and `cli` (`lodge artefact add --findings FILE`); Tests: a review upload without findings refused, one with findings read back, a non-review upload with findings refused.

### B-5 · Blocking · B1, B4, C3 (waves 2 and 3) · Adoption, a workflow change, and the repository path have no reachable caller

`workflow-set`, `workflow-adopt`, and `process-set` are person operations (plan:377, plan:709, plan:812), which answer only the passkey cookie (`ts/src/api/person.ts:9-22`); the command acts only with an agent token (W's own finding, `W:` commit 58def53, "`lodge waiting --all`: refused ... since the command acts only with an agent token").
Call 16 (plan:277-279) promises the relay for "a go, a send-back, a workflow change, adoption, and the process settings", but C3's `HeldAct` has `act: "go"` only (plan:878), and C2 gives the page only go, send-back, and the held list (plan:861).
So no existing project can ever be adopted, no workflow edited, and no repository set, which makes every claim `unknown` "no repository set" and B3's and G1's work unreachable outside tests.
Fix: C3's `HeldAct.act` becomes `"go" | "back" | "workflow-set" | "workflow-adopt" | "process-set"` with the operation's arguments in the body, each with a held-then-approved test; or C2 gains three forms; the plan picks one and D1's end-to-end test sets the repository through it.

## Important

### I-1 · Important · S1 (wave 1) · Workflow events would move `heads.rev`

`ts/src/store/events.ts:103-104` moves `heads.rev` for every kind reaching the switch, and a moved head rejects a concurrent record publish; step 2's call 9 keeps work-item kinds out of it, which slice A built as a list `WORK_ITEM_EVENTS` that returns before the switch (`A:ts/src/store/events.ts:41-48`).
S1 says "one `applyWorkflowEvent` line in `default`" (plan:403, plan:660), which runs after the switch's rev bump.
Fix: S1 adds `applyWorkflowEvent` as one entry of `WORK_ITEM_EVENTS`, and its tests assert that each of the five kinds leaves `heads.rev` unchanged.

### I-2 · Important · S1, B4 (waves 1 and 2) · T-2 and T-3 are stale against step 2's revised plan

Step 2's calls 11 and 12 (step 2 plan lines 77-79) and its wire (line 87) replace what T-2 and T-3 assume (plan:83-85): agent sessions are `run-started`, `run-reported`, `run-ended`, a `runs` table, and a step report is `session-steps`; `sessions` and `session-ended` already belong to the browser sign-in (`ts/src/store/schema.ts:82`, `ts/src/store/account-events.ts:33`).
The actor is `agent(role, session: { id; task } | null)` with `ownTask(actor, task)`, not `sessionOf(actor)`.
S1's "`session-started`'s step 2 case gains one statement" (plan:687) and its test `session-step.test.ts` would therefore edit the wrong case or none.
Fix: rewrite T-2 and T-3 to step 2's names; S1 edits the `run-started` case in step 2's run apply module; B2 reads `actor.session` directly.

### I-3 · Important · S1, B4 (waves 1 and 2) · Usage is cumulative per Claude session, not per lodge session

The hook sends `{ session, claudeSession, usage }` (`ts/src/hook/report.ts:6-11,51-52`), and `totalUsage` totals one transcript (`ts/src/hook/usage.ts:22`); one lodge session can see several Claude sessions (a `/clear`, a resume, a second Stop from another transcript), each with its own cumulative total.
Call 13's "sum each session's newest cumulative usage" (plan:266-267) and `usageByStep`'s input of one usage per session (plan:647-649) then count only the last transcript.
Fix: call 13 reads "the newest usage per (session, Claude session), summed per session"; `usageByStep`'s input is one row per (session, Claude session); a test with two Claude sessions under one lodge session; and one sentence on a newest `unknown` after an earlier known total (the plan's answer: the pair counts as unknown, s-a2y9t3).

### I-4 · Important · A2 (wave 1) · `Usage` cannot be imported into `core`

Step 2's slice B moves the hook's payload types into `app` (step 2 plan line 99); `core` imports nothing but `yaml` and `@noble/hashes` (`ts/tests/structure/table.ts:2,11`), so `core/usage-totals.ts` (plan:608-610) can only declare a second `Usage`, which is the duplicate the plan's own fallback hands to the coordinator.
Fix: W0 moves `TokenCounts` and `Usage` into `core` (one file, re-exported by `app` and `hook`), or `usageByStep` moves to B4's `app/usage-report.ts`; the first keeps A2 pure and testable alone.

### I-5 · Important · B1, B2 (wave 2) · Two sources for a task's state and step after adoption

On an adopted project a task reaches `done` only through a move (call 22, plan:296-298), but nothing writes step 2's `task-done`, so `Task.state` stays `open` and `Task.step` keeps its old free text.
Step 2 reads `state` to refuse a child under a done plan and a plan done with open children (`A:ts/src/core/tasks.ts:103-104,125-132`), and its list, show, brief, and waiting output print both fields.
B2 also hooks `settleAfter` into "step 2's task done of a child" (plan:743), which call 22 refuses on adopted projects, so the parent never settles.
Fix: a move whose `to` is `done` also appends step 2's `task-done` in the same transaction (and a send-back out of `done` a `task-reopened` with its reason), `Task.step` is shown only for an unadopted project, and B2 calls `settleAfter(parent)` from its own move into `done`, not from step 2's handler; one test per side.

### I-6 · Important · B1 (wave 2) · "In the same transaction" cannot be built through the ports as drawn

Section 7 item 1 (plan:353) writes `task-placed` in the transaction of `task-created`, but `SqliteTasks.change` opens its own transaction (`A:ts/src/store/tasks.ts:67-85`) and B1's `placeNew(workflows, task, kind)` (plan:729) is a second call; the same holds for seeding at project creation, which `SqliteProjects.create` commits alone (`ts/src/store/projects.ts:28-48`) before B1's `seedWorkflows`.
A failure between the two leaves an unplaced task on an adopted project, and B1's `adopted(position)` (plan:730) then answers false for it while section 7 item 3 (plan:362) defines adoption per project.
Fix: `Tasks.change` takes an optional `placement` that the store appends after the task event in its transaction (S1 or B1 owns that one edit), `Projects.create` takes the two default `workflow-set` bodies likewise, and `adopted` takes the project's workflows, not a position.

### I-7 · Important · S1 (wave 1) · `task-placed` lacks the entry counts the plan says it carries

Section 7 item 4 (plan:367) says `task-placed` carries "the entry number, and the `entries` count", but S1's verbatim `TaskPlacedBody` (plan:680-681) and W0's `Placement` (plan:509-513) carry only `task`, `step`, `workflowSeq`, `from`.
A workflow change with a map then resets `entries`, so fix-round counting (call 4) restarts at the change and a task in its third round is no longer flagged.
Fix: `Placement` and `TaskPlacedBody` gain `entry` and `entries`; a re-placement keeps the counts of steps that survive; S1's rebuild test includes a placement after two fix rounds.

### I-8 · Important · S1 (wave 1) · `task_positions` keyed by task alone

Task IDs are unique only within a project: `mintUnused` checks the project's own tasks (`A:ts/src/app/tasks.ts:44-47`) and the table's key is `(project, id)` (`A:ts/src/store/schema.ts`, migration 4).
S1's `task_positions(task text primary key, ...)` (plan:669) lets a second project's `k-` overwrite the first's position; T-1's `tasks(id primary key, ...)` (plan:82) is wrong the same way.
Fix: `primary key(project, task)`, and `claim_checks` indexed by `(project, task)`.

### I-9 · Important · B1, B2, B3, B4 (wave 2) · Merges that are conflicts, not unions

- `TOP_HELP` is one string literal (`A:ts/src/cli/grammar-data.ts:6-7`); B1 (`workflow`) and B4 (`process`) both edit it, as does the pinned choice list in `ts/tests/cli/grammar.test.ts` (slice A changed that line).
- `task go|next|back|moves` (B2), `task check` (B3), and `task usage`, `task list --flagged` (B4) are verbs of step 2's `task` group, `A:ts/src/cli/grammar-tasks.ts` (172 lines) with its `TaskCommand` union and the pinned verb list at `A:ts/tests/cli/grammar-tasks.test.ts:96`; three slices editing one union and one test line conflict, and seven verbs at roughly 20 lines each pass 300 lines.
- `GROUPS` is typed `VerbGroup<TaskCommand>` (`A:ts/src/cli/grammar-data.ts:27`), so B1's `workflow` group and B4's `process` group each widen that type.
- B1 (create, step, done, reopen guards), B2 (task done hook), and B4 (list filter) all edit `A:ts/src/app/tasks.ts` and `A:ts/src/api/tasks.ts`; B3 and B4 both edit step 2's task show and list output.
Fix: W0 also writes the CLI skeleton: `TOP_HELP` and both pinned lists with every step 5 command, a `GROUPS` type over a union, and one `task-verbs-*.ts` module per slice spread into `TASKS`; W0 writes the guards into step 2's task files once (each calling a B-slice function through a W0-declared signature), or the plan moves every edit of step 2's task files into one slice; the wave merge note (plan:403-404) names these as hand merges.

### I-10 · Important · B2, B3 (wave 2); C2, C3 (wave 3) · Same-wave dependencies

- B2's `gatherEvidence` calls B3's `checkClaims` (plan:803), which does not exist on B2's branch.
- B1's `reopen` "becomes `sendBack`" (plan:735), which needs B2's `back` (an app operation writing a move), not only A2's pure `sendBack`.
- C2 consumes C3's held-acts list (plan:859), built in the same wave.
Fix: W0 declares `checkClaims`' signature as a port field of `MoveDeps` (B2 tests with a fake; B3 provides it; the merge wires it); move B1's reopen branch into B2; move C2 to wave 4 beside D1 or give it C3's operation names verbatim in W0.

### I-11 · Important · B2, C3 (waves 2 and 3) · A relayed go cannot reach a person-only operation

B2 registers `task-go` person-only in `api/person.ts` (plan:743), and person operations refuse an agent token before any app code runs (`ts/src/api/person.ts:21-22`, `isPersonOperation`); C3 has `lodge task go --by` from an agent token "hold the go instead of refusing it" (plan:890), which therefore never arrives.
C3 also invents a `HeldAct.id: string` and a new `held-act-approve` operation (plan:869-879), while held items are numbered by their event's `seq` and approved by the one `approve` operation (`ts/src/app/held.ts:20-56`, `ts/src/api/person.ts:17-18`); a second approval path is a second implementation.
`approve` treats every non-`message` kind as `add` (`ts/src/app/held.ts:30-41`), so a new kind falls into the add path, and W's `presentHeld` (`W:ts/src/app/present-held.ts:76`) and its waiting item (`W:ts/src/app/waiting-across.ts:82`) switch on the same union; C3's own `presentHeld(act)` (plan:887) collides with W's export of that name in `#app`.
Fix: the relay is an agent operation `task-go-relay` in `api/operations.ts`; `HeldAct` joins `HeldDraft` keyed by `seq`; `approve` gains a branch for it, which needs workflows on `Wiring` or a second argument; C3's Files add `app/present-held.ts`, `app/waiting-across.ts`, `api/person.ts`, and the store's held decoding; no new approve operation and no second `presentHeld`.

### I-12 · Important · B2 (wave 2) · The actor rules leave the security core to the builder's guess

Call 10 (plan:252-256) and B2 (plan:775) say "`next` the step's actor or an owner" and "`back` any project member", but an agent actor has `role: string | null` (`ts/src/app/ports.ts:70-78`) and members are persons only (`ts/src/store/projects.ts:36-48`).
Unsaid: whether a role-less project token may move a `next` step whose `acts` is `planner`; whether an agent may `back` at all, and out of a `go` step (section 8 forbids the latter through `task-back`, plan:381); whether a session token may `back` its own task.
Fix: one table in B2 with rows person-owner, person-named, agent with matching role, agent with other role, agent with no role, session on its own step, session on another step, and columns `go`, `next`, `back`, each cell allowed or refused, and a test per cell.

### I-13 · Important · G1, B3 (wave 1 and 2) · "Absent" and "failed" share git's exit code, and `pushed` cannot be confirmed from `refs/heads`

`git cat-file -e <sha>^{commit}` exits 128 both for a missing object and for a folder git cannot open, so with "a git failure answers `unknown`, never `refuted`" (plan:701) an absent commit is `unknown`, and section 8's test "a claim about a commit absent there is `refuted`" (plan:384) cannot pass.
`resolveRev` (`ts/src/git/run.ts:57-65`) already separates the two (`rev-parse --verify --quiet --end-of-options`, code 1 is absent), and uses `--end-of-options`, not `--`, which after `rev-parse` would mean paths (plan:387).
The default task's `{item: pushed, check: branch}` (plan:199) checks `refs/heads/<name>` in her local clone, where the branch exists before any push, so "pushed" is confirmed for an unpushed branch.
Fix: G1 first checks the folder opens (`rev-parse --git-dir`), then uses `resolveRev` for commit and branch; `merge-base --is-ancestor` exit 1 is `refuted`, any other non-zero `unknown`; `pushed` becomes check kind `pushed` reading `refs/remotes/<remote>/<name>` (with the remote a process setting, default `origin`), or the default's item reads `branch exists` and `pushed` stays unchecked.

### I-14 · Important · C1 (wave 3) · `StepWait` is not W's `WaitingItem`

W's list items carry `project`, `question`, `options`, `about`, `by`, `at`, and `answers` (the operation and fields that answer them), keyed per kind (`W:ts/src/app/waiting-across.ts:15-43,151-161`), and a project's source is built from a `Wiring` (`waitingOf`, lines 137-149), which holds no workflows.
C1's `StepWait` (plan:841-844) has none of those fields, and C1 names "step 2's waiting module (two kinds, T-4)" where the assumption is T-6 (plan:834).
Fix: C1 adds two members to `WaitingKind` and `WaitingItem` (`go` answering with `task-go`, `start` with no answer and the sentence "waiting on the runner (build step 4)"), and gives `waitingOf` the workflows through its source; C1's Files name `waiting-across.ts` and the page's waiting list.

### I-15 · Important · A1, A2, S1, G1 (wave 1) · knip: W0's files leave `entry` too early

The table (plan:340-344) takes `core/workflow.ts` out in A2 and `app/workflow-ports.ts` out in S1, but A1 alone reads `RunsOn`, `Starts`, `ChecklistItem`, and `ARTEFACT_KINDS`, and G1 alone reads `FactAnswer` and `RepositoryFacts`; whichever of the pair merges second finds the file already out and its names flagged at the first merge (with `includeEntryExports`, `ts/knip.json`).
Fix: both files leave `entry` in the coordinator's wave 1 merge commit, after all four slices; the same for `workflow-defaults.ts` at the wave 2 merge.

### I-16 · Important · C2 (wave 3) · The page slice names a package that cannot exist and a check that cannot run

`ts/src/web/` is no package (`ts/tests/structure/table.ts:1-10`; `layoutViolations` refuses it, `ts/tests/structure/calls.ts:238-239`); the page is `ts/src/api/page.html` and `page.js`, imported as text by `ts/src/api/page.ts`, with tests under `ts/tests/api/` (W's `page-waiting.test.ts`).
lodge has no browser or screenshot tooling (`git grep -l screenshot -- ts` is empty), so "screenshots of the task view in light and dark looked at" (plan:865) cannot be met by a builder; "one e2e case" has no browser either.
Fix: C2's Files are `api/page.js`, `api/page.html`, and `tests/api/page-tasks.test.ts` in W's style; the screenshot condition goes to the coordinator after the waves with a named tool, or is dropped as step 3's.

## Minor

### M-1 · Minor · S1 (wave 1) · Copying the step into the run inside `apply`

Call 6 says each event carries what it sets (plan:241), yet S1 reads `task_positions` inside the `run-started` apply (plan:687); it replays correctly only while `task_positions` is rebuilt in the same order.
Fix: the app reads the position when it starts a session and puts `step` and `entry` in the `run-started` body (null for older events); `apply` copies from the body.

### M-2 · Minor · S1 (wave 1) · The migration count pin

`ts/tests/store/database.test.ts:47,207` pins `user_version` (3 here; step 2's merge sets the final count, step 2 plan line 91); S1 appends one migration and does not list that test.
Fix: S1's Files add `ts/tests/store/database.test.ts`, the pin raised by one.

### M-3 · Minor · A1 (wave 1) · `Problem` is a record-check shape

`Problem` has `path` and a numbered `check` (`ts/src/core/model.ts:122-126`); "one `Problem` naming the step" (plan:133) leaves both to the builder.
Fix: say `path` is `workflow:<kind>` and `check` is 0, or give A1 its own `WorkflowProblem { step: string | null; message: string }`.

### M-4 · Minor · W0, A1 (waves 0 and 1) · A second list of artefact kinds

`ARTEFACT_KINDS` in `core/workflow.ts` (plan:416) duplicates step 2's closed kind list (slice C), which call 7 says `plan` joins.
Fix: W0 adds `plan` to step 2's list and imports it.

### M-5 · Minor · B2 (wave 2) · `settleAfter` after a committed upload

`settleAfter` runs after the upload's own transaction (plan:776); a `Conflict` from a concurrent move would fail an upload already stored, and a crash between leaves a review that never settles; the handle "call 22" for idempotence points at adoption.
Fix: `settleAfter` swallows `Conflict` and answers null, `lodge task check` also settles, and the handle names call 23.

### M-6 · Minor · B2 (wave 2) · `MoveDeps` cannot write the send-back's thread message

The reason goes to the task's thread through `writeMessage`, which needs a full `Wiring` (clock, ids, settings: `ts/src/app/state.ts:24-30`, `T:ts/src/app/threads.ts:116-124`); `MoveDeps` has `workflows`, `store`, `actor` only (plan:768-772).
Fix: `MoveDeps` holds a `Wiring` plus `workflows`.

### M-7 · Minor · G1 (wave 1) · "git missing from `PATH`" is untestable through `gitFacts`

`attempt` spreads `process.env` (`ts/src/git/run.ts:18`) and `gitFacts` takes no environment, so the test must mutate the global environment.
Fix: export `gitFactsWith(env)` with `gitFacts = gitFactsWith({})`, and map `GitMissing` to `unknown`.

### M-8 · Minor · G1 (wave 1) · `merged` without `into`

"the branch HEAD names" (plan:701) is whatever she has checked out in her clone.
Fix: `into` null means the process setting's base branch, default `main`.

### M-9 · Minor · D1 (wave 4) · Paths and a clock

`docs/guide.md` does not exist; the agents' guide is `ts/src/cli/guide.md` (`ts/tests/e2e/guide.test.ts`); and comparing `lodge task show` byte for byte across `rebuild` needs a fixed clock, since silence flags read the clock (call 14).
Fix: name `ts/src/cli/guide.md`, and say the test runs with the fake clock of `ts/tests/e2e/server.ts`.

### M-10 · Minor · B1 (wave 2) · A half-adopted project

`lodge workflow set` on an unadopted project writes one kind, after which neither step 2's nor step 5's rules hold for that kind's tasks (adoption needs both kinds, plan:362).
Fix: `workflow-set` is refused before adoption with "adopt first".
