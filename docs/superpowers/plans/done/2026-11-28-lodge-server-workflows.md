# lodge server, build step 5: workflow as data, claimed and checked, usage and stuck work

## Contents

1. Goal, entries built, and what waits for steps 3, 4, 6, and 7
2. What build steps 2 and 4 give
3. The workflow document: syntax, start rules, and the two defaults
4. Acts in a person's name: held and flagged
5. Calls made (the author's, the coordinator's, and the planner's, each but the author's open to her)
6. For the author (each with a recommended answer and its cost if wrong)
7. Global constraints, shared files, and hand merges
8. Migrating step 2's free-text step and state, and replay through `rebuild`
9. Security note
10. Waves and slices
11. After the waves
12. Review findings and where this plan answers them
13. Also seen

## 1. Goal

**Goal:** a project holds one workflow per task kind as a document lodge keeps with its history.
Every task sits at one step of it, and moves on by a person's go, by review findings, by lodge's own checks, or by the start of the next step's session.
What a session reports is kept apart from what lodge has confirmed itself.
Usage is totalled per task and step, and a silent session and a task in its third fix round are flagged.
What an agent does in a person's name is either held until she approves it or done at once and flagged in her list, by a rule per kind of act per project; her decision of 2026-11-28 10:48 sets the defaults (section 4).
All of it is reachable through the API and the `lodge` command; the minimal page gains plain lists only (call 7 of the coordinator's rulings), and richer views are build step 3's.

**Spec:** `lodge spec`; the build order puts this step fifth (s-pks1qn, item 5).
The plan argues from the entries, never over them; where they disagree with this plan, they win and the builder reports it before building around it.
The frozen design (`docs/superpowers/specs/2026-11-02-lodge-server-design.md`, lines 96 to 170, 234 to 248, and 311 to 317) shows intent only.

### Entries this plan builds, by slice

| Entry | What it says (short) | Slice |
|---|---|---|
| s-81kf9s | workflow is adaptable data, lodge's process the default | A1, B1 |
| s-sge25h, s-tprwhs | a project holds its workflow, which defines a task's steps | A1, S1, B1 |
| s-c0k9hx | one workflow per task kind, by default `plan` and `task` | A1, B1 |
| s-dxmhjg | a workflow is a document; each change an event with who and when | S1, B1 |
| s-xqza9k | each step names who acts | A1, B2 |
| s-3ysqhz | each step says what moves a task on, including the next step's start | A1, A2, R2, B2 |
| s-hmj4mc | each step says whether lodge starts, suggests, or leaves a session to a person | A1 (stored), C1 (waiting item) |
| s-mrnqdh | each step names where its session runs | A1 (stored, default `any-runner`), R2 (read when a step run is launched) |
| s-krdpxq | artefact kinds a step needs and must leave | A1, A2, B2 |
| s-68mfam | a list of steps with named back-edges | A1, A2 |
| s-an745k | checklist per step; an unreported item or a skipped step shows | A2, B3, C2 |
| s-pttahq | reviews report findings with severity through the review artefact | R1 |
| s-pw47pk | `no_findings_above` read from findings | A2, B2 |
| s-d0tvr8 | a move driven by a session's review is shown as reported | A2, B2 |
| s-h48a8n | a fix round is one entry into a fix step | A2 |
| s-47p36g | lodge flags a task in its third fix round | A2, B4, C1 |
| s-0tn1e8 | the default `plan` workflow | A1 (`DEFAULT_PLAN`) |
| s-hke5m9 | the default child `task` workflow; children run in order on the plan's branch | A1 (`DEFAULT_TASK`), B2 (order), W0 and S1 (the child's branch is its plan's) |
| s-73ee5k, s-azfcx4 | lodge tracks the one step a task occupies | S1, H1, B2 |
| s-r2cc8d | a session reports its to-do items under the task's step | R2, B3 |
| s-1hecad | a to-do item may name the commit or branch it produced | R2, B3 |
| s-4na883, s-cg69z0, s-jqh7hf | reported is shown as reported; checked only when lodge confirmed it | B3, C2 |
| s-ecj6se | lodge confirms a named commit or branch exists | G1, B3 |
| s-j1bvy2 | lodge confirms a branch is merged | G1, B3 |
| s-4p2vsz | lodge confirms the gate by a runner's rerun | B3 (the claim kind and its `unknown` outcome only; the rerun waits for step 4) |
| s-7aqvsh | the interface shows reported and checked apart | B3, C2 (wire and command); the interface waits for step 3 |
| s-gnn2ha | a step can require checked rather than reported state | A2, B2 |
| s-vvtd7f, s-8v6ek2 (its step 5 line) | usage totalled per task and per step | R2, A2, B4 |
| s-pekv90 | lodge flags a session silent longer than a project-set time | B4 |
| s-nfgv2t (its step 5 line), s-paf12c | a step needing a go is a waiting item | C1 |
| s-r2k5t2 | with no runner online, a start becomes a waiting item | step 4's start items (`ts/src/app/start-items.ts`); R2 adds the step to them and C1 shows them |
| s-pyr5rx | a person moves a task on with a go or sends it back with a reason | B2, C1 |
| s-h4x7bx | the parent waits at its build step until every child is done | A2, B2 |
| s-xy6qte | no merge to main without a person's go | A1 (`merge` is a `go` step), section 9, question F-4 |
| s-yenn11, d-zzfmj2 | a person's decision is written only through that person | Q1 (the wording changes, section 4) |

### What this plan leaves to other steps

- Step 3 (the interface): the task page (s-h1e6jc), the board by step (s-bxws89), the workflow view (design line 276), showing reported and checked apart on screen (s-7aqvsh), and the full approval interaction (s-s5fa8n).
  Every answer here carries the fields those views need, with `reported` and `checked` as separate fields; the minimal page gains only plain list items and buttons in `ts/src/api/page.js` (slices P1 and C1).
- Step 4 (the runner): starting a session when a step says `starts: lodge` (s-hmj4mc, s-dazqbj), and rerunning the gate (s-4p2vsz).
  This plan stores `starts` and `runs_on`, writes the start rules into the document with their validation and an answer to "may role X start role Y on this task", reads `runs_on` when a step run is launched (R2, s-mrnqdh), enforces the start rules in step 4's launch path (B2's `StartGate`), and records a gate claim as `unknown` with "waits for a runner (build step 4)".
  Nothing in this plan imports or calls a runner; a step run is launched through step 4's `session-launch`, which places it on a runner.
- Step 6 (code views): the fetched clone of each repository (s-40yykh, s-1k9wbc), a task's code links (s-1csktg, s-ts16f0), and merging on a go (s-9sjp9z).
  This plan reads facts from a local repository only (call 12, F-1), never answers `refuted` from a copy that may be behind (coordinator's ruling 2), and leaves to step 6 how a merge treats a flagged go (F-4).
- Step 7 (several people): roles beyond the one owner (s-x7sw4r, s-pjnxhg, s-3y79d0).
  `acts: member` and `acts: person:<name>` parse and are checked against `members` today, where the one signed-in person is the owner (`ts/src/store/projects.ts:36-48`).

## 2. What build steps 2 and 4 give

Steps 2 and 4 are merged into `main` (b7eae25); their plans are `docs/superpowers/plans/done/2026-11-28-lodge-server-tasks.md` and `docs/superpowers/plans/done/2026-11-28-lodge-server-runner.md`, the second with what its build changed in its section 12.
W0 diffed this section against `main` at b7eae25; every name below is cited from there.

### Tasks, events, and migrations (step 2)

- **Tasks:** `TaskKind` is a const object and a type in `ts/src/core/tasks.ts:3-4`, re-exported by `#core`; `TaskState` (`open`, `done`) is declared at line 5 and not exported until W0.
  `Task` has `id`, `title`, `text`, `kind`, `parent`, `assignee`, `step` (free text), `state`, `builtFrom`, `created`, `by`, `stepSet`, `markedDone`, and `reopened` (`ts/src/core/tasks.ts:17-32`).
  `TaskChange` is a union keyed by `change` (`created`, `assigned`, `step`, `done`, `built-from`, `reopened`); `changedTask` folds it and `taskRefusal` validates it inside the store transaction (`ts/src/core/tasks.ts:108-190`); an agent's reopen is refused there as `forbidden` (`ts/src/core/tasks.ts:115`).
  The port is `Tasks { tasks(project); creator(project, id); change(project, actor, change) }` (`ts/src/app/tasks.ts:8`), served as `ApiOptions.tasks`; `SqliteTasks.change` opens its own transaction and writes `TASK_EVENTS[change.change]` (`ts/src/store/tasks.ts:46-87`).
  The table is `tasks(project, id, created, body, session)` keyed by `(project, id)`; `session` is the session that created the task, which `Tasks.creator` answers.
- **Event kinds and the head seam:** `TASK_EVENTS` (`ts/src/store/task-events.ts:5`) names `task-created`, `task-assigned`, `task-step`, `task-built-from`, `task-done`, and `task-reopened`; `WORK_ITEM_EVENTS` (`ts/src/store/events.ts:60-71`) maps each exact kind to its apply function: the task kinds, `work-thread`, `work-held`, `work-approved`, `work-declined`, the run kinds `run-started`, `run-reported`, and `run-ended`, `artefact-uploaded`, step 4's placement kinds (`run-placed`, `run-placement-started`, `run-relayed`), `run-starts-setting`, and the start item kinds (`run-start-waiting`, `run-start-flagged`, `run-start-closed`); those kinds leave `heads.rev` alone, and every other kind but `project` moves it (`ts/src/store/events.ts:155-156`).
  A new kind joins by one entry in that map.
- **Migrations:** twelve; `tasks` is 4, `work_threads` 5, `runs` 6, `artefacts` 7, `machines` 9, `placements` and `starts_settings` 10, `start_items` 11, and `server_values` 12 (`ts/src/store/schema.ts`).
  The pins are at `ts/tests/store/database.test.ts:47,207`, and the rewind test at line 251 drops every table added after migration 7; a slice adding a migration moves both pins and adds its tables to that rewind.
- **Command grammar:** `parseVerbs` and `VerbGroup<C>` (`ts/src/cli/verbs.ts`); `GROUPS` (`ts/src/cli/grammar-data.ts:31`) holds `task`, `session`, and `artefact`; `TASKS` and `TaskCommand` in `ts/src/cli/grammar-tasks.ts` (148 lines); `TOP_HELP` one string literal (`ts/src/cli/grammar-data.ts:9`); pinned lists in `ts/tests/cli/grammar.test.ts`, `ts/tests/cli/grammar-tasks.test.ts`, and `ts/tests/e2e/help-lists-every-command.test.ts`.
- **Threads on work items:** kind `work-thread`, table `work_threads`; `writeMessage` resolves `k-`, `a-`, and `r-` subjects (`ts/src/app/work-threads.ts`); a message's keys are `by`, `when`, and `where`, and a new optional key keeps old rows readable (`ts/src/core/threads.ts`, `readMessage` at line 88); a row records per message the session that wrote it (`writers`).
- **Held items:** `HeldDraft = HeldAdd | HeldMessage`, `Held = HeldDraft & { seq; at }` (`ts/src/app/ports.ts:155-177`); the store port is per project (`Projects.storeFor`), with `hold`, `held`, and `decline` (`ts/src/app/ports.ts:105-107`); the body is stored as JSON; `held()` answers only `open` rows (`ts/src/store/sqlite-store.ts:151-163`); `approve` and `decline` find a held item by `seq` and refuse anyone but the named person, and `approve` treats every kind but `message` as an add (`ts/src/app/held.ts:12-62`).
  A record add is held as `held` and settled by `approved` or `declined`, which move `heads.rev`; a message on a work-item thread is held as `work-held` and settled by `work-approved` or `work-declined`, which leave it alone (`ts/src/store/work-thread-events.ts:5-10`); `settleHold`'s `open` guard serves both (`ts/src/store/events.ts:88-102`).
  An add is held when `awaitsPerson` finds a new decision `decided_by` a person other than the actor (`ts/src/app/awaits.ts:5-20`, `ts/src/app/writes.ts:138-160`; d-znagqe); a message `--by` a person from an agent is held (d-2v8vtk).
- **Decisions and confirmation:** a decision's keys are `DECISION_KEYS` (`ts/src/core/headers.ts:33`); `decided_by` is immutable (`ts/src/core/check-immutable.ts:15`); a person confirms a decision through the person operation `confirm` (`ts/src/api/person.ts:19,95-100`), and an agent's own decision waits in her list as "decision to confirm".
- **Names already taken:** `Placement` is the outline's type in `#core` (`ts/src/core/order.ts`) and step 4's session placement in `#app` (`ts/src/app/placements.ts:4`), so this plan's type is `StepPosition` and its fields are named `position`; `relaying` and `Relay` (`ts/src/app/relay.ts`) are step 4's relay of her thread messages to sessions, so this plan's agent operation `relay` is built by the function `relayAct`; `ts/src/app/start-rules.ts` is step 4's launch rule, so A2's pure answer lives in `ts/src/core/workflow-starts.ts`.
- **Waiting across projects:** `WaitingKind` is `held draft`, `decision to confirm`, `thread` (a session's question is a `thread` item naming its `session`), `start`, and `started` (`ts/src/app/waiting-across.ts:19-25`); `WaitingItem` with `answers`; `waitingOf` (line 198) answers the held, confirm, and thread items, and step 4 composes start items over it as a `WaitingSource` through `withStarts` (`ts/src/app/waiting-starts.ts`); `presentHeld` is the one rendering of a held item (`ts/src/app/present-held.ts:76`); the page draws held items in `hold()` (`ts/src/api/page.js:89`), sessions in `ts/src/api/page-sessions.js`, and replies through `ts/src/api/page-reply.ts`.
- **Usage:** `TokenCounts` and `Usage` are in `ts/src/app/run-model.ts:3-10`, imported by the hook from `#app`; the usage report carries Claude Code's `claudeSession`, and totals are cumulative per transcript.
- **Tokens:** `token-issue` takes a `role`, any name matching the project-name pattern (`ts/src/api/tokens.ts:27-32`); `Actor` is a person or `agent(role, session)` with `role` and `session` each nullable (`ts/src/app/ports.ts:124-132`).
- **Person operations** answer only the passkey cookie with the server's `Origin` (`ts/src/api/session.ts:14`); each family registers by one `isXOperation` test and one `if` in `personOperation` (`ts/src/api/person.ts:24-49`); the command sends only an agent token, so the command cannot carry a person.

### Sessions, runs, and launches (steps 2 and 4)

- **Runs:** a session is a run, events `run-started`, `run-reported`, and `run-ended` (`ts/src/store/run-events.ts:7-10`), table `runs`, IDs `r-`; `Run` has `agent` (one line, a launch's `AgentKind`), `steps`, `usage` per Claude session, `ended`, and `endReason` (`EndReason`, the agent's words or a runner code) and no role (`ts/src/app/run-model.ts:39-56`).
  The wire is `session-start`, `session-steps`, `session-status`, `session-heartbeat`, `session-usage`, `session-end`, and the rest of `SESSION_FIELDS` (`ts/src/api/sessions.ts:20-31`); the reports are `ProjectRuns.steps`, `status`, `heartbeat`, `usage`, and `end` (`ts/src/app/runs.ts`).
- **Who writes what:** `ownTask(actor, task, creator)` answers whether a session token may write to a task, `creator` from `Tasks.creator` (`ts/src/app/session-rules.ts:6`); `mayRecordSession` answers yes for a person and a project token and no for a session token on a session recorded by hand (`ts/src/app/session-rules.ts:17`, `ProjectRuns.start`); `mayReportOn` accepts a project token's report only on a live cloud placement or a session recorded by hand (`ts/src/app/session-rules.ts:23`).
- **Launches (step 4):** the operation `session-launch { task, agent, subject, seen }` (`ts/src/api/agent-launch.ts:9`) asks `Dispatch.launch`, which asks `startRules` (`ts/src/app/start-rules.ts:68`), step 4's fixed rule: a person starts any `AgentKind` (`claude-code`, `codex`, `cloud`) at depth 0; a live session lodge launched starts on its own task and the tasks it created, at depth at most `MAX_DEPTH` (2, `ts/src/core/runner-modes.ts:12`), with at most `MAX_LIVE_PER_ROOT` (4) live and `MAX_TOTAL_PER_ROOT` (10) in all per chain, counted by `Placements.counts(project, session)` (`ts/src/store/placements.ts:165`); a session's start waits for the person unless the `starts` setting is `at-once` and it is its own kind in the same or a narrower mode on its own machine.
  A launch records the run through `recordRun` (`ts/src/app/runs.ts`, `StartRun` in `ts/src/app/dispatch-runs.ts`), and the run's token goes to the launched session through its runner, never to the starter; `RunOf` answers a run's role, `null` today (`ts/src/app/dispatch-runs.ts:78`).
- **Start items (step 4):** a start with no runner of the assignee online, or held, becomes a start item (`StartItems.wait`, reason `no-runner` or `held`), which stores its person and waits in her list as `start`; a session's start that acted at once is a `started` item (`ts/src/app/start-items.ts`, `ts/src/app/waiting-starts.ts`); `start-accept` launches a waiting one (`ts/src/api/runner-operations.ts:12`).
  So s-r2k5t2 (with no runner online a start becomes a waiting item) is built, and this plan's starts use it.
- **Lodge's own writes:** step 4 writes them with actor text `server`: `person("server")` in `ts/src/app/dispatch-runs.ts:38` and `ts/src/api/runners.ts:27`, and `ACTOR` in `ts/src/store/start-item-events.ts:11`; W0's `LODGE` answers the same text.
- **Replies:** a session's reply is written in its thread through one `writeReply` (`ts/src/app/dispatch.ts`), cleaned by `suppliedLines`, which keeps tabs; one bound, `REPLY_LIMIT` with `leftOut`, serves every reply path (`ts/src/core/text.ts:62-64`).
- **Relay of her messages:** step 4 sends a session, in cursor order, every message of its thread that its owner wrote as a person with no session as writer (`ts/src/app/relay.ts:40-66`).
- **Artefacts:** kinds `mock`, `report`, `review`, `brief`, and `other` (`ArtefactKind`, `ts/src/app/artefacts.ts:9-15`); each upload is a new version; the upload is `ProjectArtefacts.add` (`ts/src/app/artefacts.ts`), its operation `artefact-add` (`ts/src/api/artefacts.ts:7`), its command `lodge artefact add`.
- **The brief:** `taskBrief` (`ts/src/app/brief.ts:75`) and its text `briefText` (`ts/src/app/brief-text.ts:74`).

### What section 1 left to step 4 that step 4 did not build

Step 4 was planned and built without workflows, so three things section 1 sends to it are not there: starting a session when a step says `starts: lodge` or offering one for `suggest` (s-hmj4mc, s-dazqbj), reading `runs_on` (s-mrnqdh), and rerunning the gate (s-4p2vsz).
`runs_on` is read by R2 (below).
Who builds the other two is not settled, so section 1 still sends them to step 4; until it is, a `starts: lodge` or `suggest` step starts nothing by itself, and a gate claim answers `unknown`.

## 3. The workflow document

The syntax is left to the builder (design lines 168 and 313; d-11yx0r's reasoning: "The exact syntax remains open").
This plan proposes it, and slice A1 builds exactly this.

### Form

A workflow document is YAML, one per task kind, read with `loadYaml` (`ts/src/core/yamlio.ts:77`), since `yaml` is one of `core`'s two allowed packages (`ts/tests/structure/table.ts:11`).
Top-level keys, every other key refused: `kind` (`plan` or `task`), `steps` (a non-empty list, in order), and `start` (the start rules below).

A step's keys, every other key refused:

| Key | Values | Default | Entry |
|---|---|---|---|
| `name` | `^[a-z][a-z0-9-]{0,31}$`, unique in the document, not `done` | required | s-tprwhs |
| `acts` | `owner` or `member` (a person role); `person:<name>`; `lodge`; any other name of the same pattern (an agent role such as `planner`) | `lodge` | s-xqza9k |
| `moves_on` | `go`; `next`; `{no_findings_above: important \| minor \| none}`; `{check: children_done}` | `next` | s-3ysqhz, s-pw47pk |
| `reviews` | an integer from 1 to 5, on a `no_findings_above` step only | 1 | s-pw47pk |
| `starts` | `lodge`, `suggest`, or `hand` | `hand` | s-hmj4mc |
| `runs_on` | `server`, `any-runner`, `cloud`, or `runner:<machine>` | `any-runner` | s-mrnqdh |
| `takes` | a list of artefact kinds | `[]` | s-krdpxq |
| `gives` | a list of artefact kinds | `[]` | s-krdpxq |
| `on_fail` | a step name (see "Edges") | absent | s-68mfam |
| `then` | a step name, or `done` | the next step in the list, or `done` after the last | s-68mfam |
| `checklist` | a list whose items are a text, or `{item: <text>, check: commit \| pushed \| merged \| gate}` | `[]` | s-an745k, s-4na883 |
| `requires` | `reported` or `checked` | `reported` | s-gnn2ha |

### Meanings

- **`next`** moves the task on at the next step's start (s-3ysqhz): a step run started on the task for the step `then` names moves the task there, basis `reported`; a self-registered session (step 2's `session start`) has no step and moves nothing.
  The start is the gate: it is refused, with the reasons, while the current step's `gives` lack a version at this entry, or while a `requires: checked` item is unconfirmed (call 27).
  The run's role is the step's `acts`, set by lodge from the step it is started for, never named by the starter (call 26).
- **`{no_findings_above: minor}`** reads every `review` version uploaded at this entry by a qualifying uploader: a person, or a step run started for this step and entry, uploading with that run's own token, its role taken from the step (coordinator's ruling 4; call 26).
  It sends the task to `on_fail` as soon as one qualifying review has a finding above Minor, and moves it to `then` once at least `reviews` qualifying reviews have none; `important` allows Important and Minor, `none` allows none (s-pw47pk).
  A version with `findings: null` (one uploaded before this plan) never qualifies.
- **`{check: children_done}`** moves a `plan` on when it has at least one child and every child is at `done` (s-h4x7bx); the move's basis is the weakest among the children's last moves, in the order `reported` below `checked` below `go`, an unconfirmed relayed go counting as `reported` (call 10).
- **`go`** moves the task on only by a go from the person or role `acts` names, or from a project owner (s-pyr5rx).
  A go overrides a findings threshold and `next` only: it never moves a `plan` past `children_done` with a child open, nor past an unconfirmed `requires: checked` item (call 10).
- **A send-back** goes to `on_fail` when no target is named, else to any step at or before the current one; a send-back from `done` reopens the task (call 21).
- **Edges:** an `on_fail` names an earlier step, or a later step that no `then` names, a defaulted `then` (the next step in the list) counting as naming it; a later step so named is a fix step.
  A fix step's `then` names a step at or before some step whose `on_fail` names it; every other `then` names a later step or `done`.
  So the document stays a list with named back-edges (s-68mfam), and the explicit pass target (call 3) never makes it a free graph.
- **A fix round** is one entry into a fix step (s-h48a8n).
- **A skipped step** (s-an745k) is a step before a placement's step that the task never entered: placement at adoption or by a workflow change's map (`StepMove.skipped`).
  A pass from `plan-review` to `build` does not count `plan-fix` as skipped, since `then` names `build`.
- **A checklist item with `check`** is one lodge can confirm (call 11); `requires: checked` means every such item must be confirmed before the task moves on (s-gnn2ha).
- **`takes` is advisory** (a missing input shows and never blocks), **`gives` blocks** (call 8).

### Start rules (coordinator's ruling 6)

The author, 2026-11-28: "task-coordinators may start buid or plan or other sessions for example or a coordinator a task-coordinator and so on. Could be rule based who is allowed to start what."
The document's `start` key holds the rule; step 4's launch path reads it when a step run is launched (B2's `StartGate`).

```yaml
start:
  may_start:
    coordinator: [task-coordinator, planner, reviewer, builder, rechecker]
    task-coordinator: [planner, reviewer, builder, rechecker]
  max_depth: 2
  max_live: 4
```

- A person may start any role.
- An agent role may start only the roles listed under its name; a role not listed as a key may start none, and a plain session, which holds no role, may start no step run.
- The rules only narrow step 4's fixed rule (`ts/src/app/start-rules.ts:68`), which still bounds every launch.
- Depth is counted as step 4 counts it: a run a person starts has depth 0, and a run started by a run of depth `d` has depth `d + 1`; a start beyond `max_depth` (0 to `MAX_DEPTH`, 2, `ts/src/core/runner-modes.ts:12`) is refused.
- `max_live` (1 to `MAX_LIVE_PER_ROOT`, 4) bounds the runs not ended in one chain at once, counted by step 4's `Placements.counts`.
- Step 5 builds the key, its validation, and the pure answer `startRuleProblems` (slice A2) with an agent operation `may-start` and `lodge workflow may-start <task> <role> [--as ROLE] [--depth N]` (slice B1).
  The rules bind only a launch for a step (R2's `step` on `session-launch`); a plain launch keeps step 4's fixed rule alone, and step 2's `mayRecordSession` (`ts/src/app/session-rules.ts:17`) governs only the self-registration of plain sessions (call 25).
- The start rules are part of the workflow document, so changing them is a held act for an agent (section 4).

### Validation

The check of a document (slice A1) answers a list of `WorkflowProblem { step: string | null; message: string }` and refuses:

- an unknown key, a duplicate or malformed name, or a step named `done`;
- an edge to a step that does not exist, or an edge against the rule under "Edges";
- a step no path from the first step reaches, or a step from which no path reaches `done`;
- `on_fail` on a step whose `moves_on` is `next` (it cannot fail);
- `no_findings_above` on a step whose `gives` lacks `review`, or `reviews` on any other step;
- `{check: children_done}` in a `task` document (children have no children, `ts/src/core/tasks.ts`, `createdRefusal`);
- `go` with an `acts` that is not a person or person role, or a person role on a step whose `moves_on` is not `go`;
- `starts: lodge` or `suggest` with an `acts` that is not an agent role;
- `requires: checked` on a step with no checklist item that has a `check`;
- an artefact kind outside step 2's closed list with `plan` added (call 7);
- in `start`, a key or listed role that is not an agent role name or is `lodge`, or a bound outside the ranges above.

### The default `plan` workflow (s-0tn1e8)

```yaml
kind: plan
steps:
  - name: mock
    acts: owner
    gives: [mock]
    moves_on: go
  - name: plan
    acts: planner
    takes: [mock]
    gives: [plan]
  - name: plan-review
    acts: reviewer
    gives: [review]
    moves_on: {no_findings_above: minor}
    reviews: 2
    on_fail: plan-fix
    then: build
  - name: plan-fix
    acts: planner
    gives: [plan]
    then: plan-review
  - name: build
    acts: lodge
    moves_on: {check: children_done}
  - name: review
    acts: reviewer
    gives: [review]
    moves_on: {no_findings_above: minor}
    on_fail: fix
    then: merge
  - name: fix
    acts: builder
    gives: [report]
    then: review
  - name: merge
    acts: owner
    moves_on: go
start:
  may_start:
    coordinator: [task-coordinator, planner, reviewer, builder, rechecker]
    task-coordinator: [planner, reviewer, builder, rechecker]
  max_depth: 2
  max_live: 4
```

### The default `task` workflow (s-hke5m9)

```yaml
kind: task
steps:
  - name: build
    acts: builder
    starts: lodge
    takes: [brief, plan, mock]
    gives: [report]
    checklist:
      - failing test seen
      - tests pass
      - {item: committed, check: commit}
      - {item: pushed, check: pushed}
  - name: review
    acts: reviewer
    gives: [review]
    moves_on: {no_findings_above: minor}
    on_fail: fix
    then: done
  - name: fix
    acts: builder
    gives: [report]
    then: recheck
  - name: recheck
    acts: rechecker
    gives: [review]
    moves_on: {no_findings_above: minor}
    on_fail: fix
start:
  may_start:
    coordinator: [task-coordinator, planner, reviewer, builder, rechecker]
    task-coordinator: [planner, reviewer, builder, rechecker]
  max_depth: 2
  max_live: 4
```

Both defaults meet the edge rule: `plan-fix` and `fix` are named only by `on_fail`, and their `then` names a step at or before a step that sends them work (`plan-review`; `review` and `recheck`); every other `then` names a later step or `done`.
Each fix step gives what its step remakes, so the `next` gate holds the recheck until a fix is uploaded.
Where they differ from the design's sketch (design lines 114 to 166), each is a call in section 5: the explicit `then` (call 3), `acts: lodge` on `build` (call 2), the checks on `committed` and `pushed` (call 11), and `reviews: 2` on `plan-review` (call 26).
Where they differ from lodge's own build process (rechecks after a plan fix, the preflight scan before build) is question F-2.

## 4. Acts in a person's name: held and flagged

This section is the author's decision of 2026-11-28 10:48, answer "A", built as written.
Her words: confirming "costs me mainly time", and "I'm worried it could hold up development".
Her rule across it: nothing an agent does is recorded as hers until she confirms it.

### The rule

- Only acts that widen an agent's own rights are held: changing the workflow, changing who may start what (the `start` key), and changing the hold rules themselves.
- Every other act an agent does in a person's name is done at once and flagged in her list.
- Which state applies is data: one rule per kind of act per project, `hold` or `at-once`, stored as the project's act rules (S1's `process_settings` row, field `acts`, written only by the event `act-rules-set`).
- The defaults are declared once, `DEFAULT_ACT_RULES` in W0, whose values are the Rule column below; a kind absent from a stored row reads as its declared default, and `ruleFor(rules, kind)` answers `hold` for every kind in `FIXED_HOLD` (`workflow-change`, `start-rules-change`, `rules-change`) whatever is stored; `relayAct` reads a rule only through `ruleFor` (W0's test `absent_or_stored_at_once_never_means_at_once_for_fixed_hold`).
- S1's `setActs` also refuses `at-once` for `FIXED_HOLD` whoever writes, so neither a relay, nor replay, nor her own operation stores it (her point 3).
- The act rules change only through a held `rules-change` for an agent, or through her own direct `rules-set` person operation; settings and act rules are two event kinds, `process-set` and `act-rules-set`, so no settings or repository change carries them (coordinator's ruling 11).

### Kinds of act, and what Reverse does

One rule holds for every reversal.
Reverse is offered on a flagged row only while the handler's `reversible` answers nothing; otherwise the row shows the reason and offers Confirm alone.
A reversal is one port write, which writes the inverse of the stored effect and `act-reversed` (the transaction rule below).
The reversal of a move writes `step-moved` with `reverses: <seq of the move>`, which restores the position stored before that move exactly (step, entry, and the count of entries into every step) and is not an entry.
So a reversal leaves the fix-round counts and the qualifying reviews as they were before the reversed move; and since a move's window closes at the first upload after it, no review was uploaded at the entry a reversal leaves.

| Act kind | What it does | Rule | What Reverse does, and when it is no longer offered | Handler slice |
|---|---|---|---|---|
| `workflow-change` | sets or adopts a workflow document | `hold`, fixed | never offered: Decline drops it before it exists; after approval a change back is a new act | B1 |
| `start-rules-change` | a document change touching only `start` | `hold`, fixed | as above | B1 |
| `rules-change` | changes the act rules | `hold`, fixed | as above | P1 |
| `go` | moves a task on at a `go` step, or past a findings or `next` step (call 10) | `at-once` | restores the position before the move; no longer offered once the task has a later move, run start, or upload, or once a move rests on it (a parent's move whose `rests` lists it), and the row then reads "no longer reversible: send it back instead" | B2 |
| `send-back` | sends a task back, with a reason | `at-once` | as `go` | B2 |
| `reopen` | sends a task back from `done`, with a reason | `at-once` (M-1 of the second recheck) | restores `done` and writes `task-done` in the same transaction; offered in the same window as `go` | B2 |
| `repository-change` | sets the repository, remote, or base branch | `at-once` (F-5) | restores the earlier setting and, in the same write, withdraws the claim checks run under the reversed version and under every later version with the same repository (they read `unknown`, "checked against a reversed setting"); every move resting on them shows basis `reported`, and no task moves back, past a `requires: checked` step included (F-5); a later change to the silent time does not close it | B1 |
| `settings-change` | sets the silent time | `at-once` | restores the earlier time; only flags rest on it, and they are computed on read | B1 |
| `message` | a thread message in her name | `at-once` | writes a message `by` her in the same thread saying the earlier one is withdrawn, with her reason; sessions that read the first are not undone, and the row says so | Q1 |

A decision is not an act kind: a decision from her words is the agent's own decision, confirmed through the existing `confirm` operation (below, and call 31).

### Two states, one mechanism (her point 1)

- **Held:** the act does not exist until she approves it.
  Approve applies it with her as actor, since her approval is her own act; Decline drops it, with a reason.
- **Flagged:** the act is current at once, written with the agent as actor, `for` her, and her words; her list shows it as done and not yet confirmed.
  Confirm marks it hers (for a message, it also writes her own message, below); Reverse, with a reason, does what the table says.
- One path carries both: the `held` row keyed by `seq` (`ts/src/app/held.ts:9-57`), with `held()` answering `open` and `flagged` rows (today it selects `open` only, `ts/src/store/sqlite-store.ts:151-163`), one `approve` and one `decline` (Confirm and Reverse on a flagged row), one rendering in `presentHeld`, one waiting item in `waitingOf` (`heldItem`, `ts/src/app/waiting-across.ts:114`), and one page drawing in `hold()` (`ts/src/api/page.js:89-124`).
- The events of an act are `act-held`, `act-applied`, `act-approved`, `act-declined`, and `act-reversed`, all in `WORK_ITEM_EVENTS`, none moving `heads.rev`, as step 2's `work-approved` (coordinator's ruling 3); a record add keeps `held`, `approved`, and `declined`, and `settleHold`'s `open` guard (`ts/src/store/events.ts:89-100`) serves only those.
- The row's `state` (`open`, `flagged`, `approved`, `declined`, `reversed`) is set by those events' apply functions in the projection and never stored in the `act-held` body, so replay rebuilds it.
- An agent relays an act through one agent operation, `relay { act, person, task, words, where, when, payload }`, built in P1, which refuses, writing nothing:
  - a `person` who is not a member of the project;
  - a task-scoped act (`go`, `send-back`, `reopen`, and a `message` on a work-item thread) on a task `ownTask(actor, task, creator)` refuses (`ts/src/app/session-rules.ts:6`);
  - a project-scoped act (workflow, start rules, rules, repository, settings) from a session token; a `message` on a record thread is allowed where the session token's own record-thread write is (step 2 call 10);
  - an act whose handler's `check` refuses, run first as a dry run.
- Then `act-held` is written in its own transaction; under `hold` the answer says it waits for her, and under `at-once` the handler's `apply` runs.

**The transaction rule**, one for every act: every change an act makes after `act-held` happens in exactly one port write, which carries `stamp: ActStamp { seq, event, from }`.
Inside that write's transaction the adapter checks that the row is at `from`, writes the effect, and appends `event`, whose apply sets the row's state; when the row is not at `from`, it writes nothing and answers `already` (W0's `stampAct`).
Each handler's `apply` and `reverse` make exactly one port write: a send-back's or reopen's reason is in the move (call 22), and a repository reversal's withdrawal is in the settings write.
A moment with no effect writes through the project's store, `Store.mark(stamp, reason)` (W0 item 7).

| Moment | The one write | `event` | `from`, then state |
|---|---|---|---|
| an at-once act applied | the handler's `apply`, as the agent | `act-applied` | `open`, then `flagged` |
| a held act approved | the handler's `apply`, as her | `act-approved` | `open`, then `approved` |
| a held act declined | `mark` | `act-declined` | `open`, then `declined` |
| a flagged act confirmed | `mark`; for a message, her message | `act-approved` | `flagged`, then `approved` |
| a flagged act reversed | the handler's `reverse`, as her | `act-reversed` | `flagged`, then `reversed` |

- So a second apply, approve, confirm, or reverse of one act writes nothing (S1's and P1's tests).
- If an at-once `apply` fails, nothing of the effect exists; `relayAct` then marks the row `act-declined` with "could not apply: <reason>" and answers the problem, so nothing waits on her.
  If the server stops between `act-held` and the apply, the row stays `open` and waits on her as a held act.
- A reversal compares the fields the act set with the stored `after`; if one of them changed since, the answer is `Conflict` naming it, and nothing is undone.
- A person acting as herself (passkey) does an act directly through her own operation; nothing is held or flagged, since nothing is in someone else's name.

### Nothing an agent does is recorded as hers (her point 2)

- A flagged act's events carry the agent as actor, with `for: <person>` and her words, where, and when; a move made by one carries `relayed: <seq>` (`StepMove.relayed`).
- Every view shows it as the agent's until `act-approved`.
  The basis a move counts as is one function, `effectiveBasis(move, state)` (A2): `reported` for a relayed go not yet confirmed, `go` once confirmed, else the stored basis; every reader of a basis calls it (A2, B2, C1, C2).
  A parent's basis is fixed when it settles, so a parent that settled on an unconfirmed child go stays `reported` after she confirms it.
- **Decisions:** an agent writes a decision from her words under its own role, `decided_by: <its role>` with `quote: {text, where, when}` holding her words; it is the agent's decision, current at once, and waits in her list as the existing "decision to confirm".
  Confirm is the existing `confirm` operation (`ts/src/api/person.ts:16`), whose confirmation decision makes it read as hers; Reverse is a replacing decision.
  So a decision has one confirm path, and Q1 refuses an agent's add with `decided_by` a person, naming this form (call 31).
- **Messages:** an agent's message in her name is written `by` the agent with the new optional key `for: <person>` (an old message without it reads as before, `ts/src/core/threads.ts` `readMessage`), with a flagged row of kind `message`.
  Confirm writes, as the `act-approved` write, a message `by` her in the same thread, "I confirm message N, written for me by <role>.", with `where: held list`; so the tree under `lodge/threads/` (`ts/src/core/threads.ts:23-30`), the export, and every thread read show her own message beside the agent's and never the agent's message as hers.
- Lodge's own moves (findings, children done, `next`, branch assignment) carry `LODGE`, an actor kind of its own (`{ kind: "lodge" }`, W0) that no token produces; `token-issue` also refuses the role `lodge` (`ts/src/api/tokens.ts:21-22`; H1), and the start rules refuse it as a role name (A1).

### Counts (her point 4)

- Lodge counts, per kind of act: held rows waiting now, held rows settled, and their minutes from `act-held` to `act-approved` or `act-declined`; flagged rows confirmed, reversed, and still unconfirmed, with their minutes to Confirm shown apart, since nothing waited on them (P1, `heldCounts`).
- Read through the operation `held-counts` and `lodge held counts`.

### Drafts already held today (her point 5)

Today an agent's decision `decided_by` a person is held whole (`ts/src/app/writes.ts:138-160`, `ts/src/app/awaits.ts:5-20`; d-znagqe), and so is a message `--by` a person (d-2v8vtk).
Slice Q1 moves both to the forms above: the decision to the agent's own decision with her quote, and the message to a flagged act.
The entries whose wording must change before Q1 builds are listed in Q1; `rebuild` stays correct because a `held` event stored before Q1 replays as it does today, and can still be approved or declined.

## 5. Calls made

Each call is marked by whose it is.
The author's call is hers and is built as written.
The coordinator's and the planner's are open to the author; each says its cost if wrong.

### The author's call

- **AU-1, held and flagged acts** (2026-11-28 10:48, "A"): section 4, as written there.

### The coordinator's rulings

1. Acts in a person's name go through the one held mechanism (keyed by `seq`, one approve path, one `presentHeld`), with which acts wait being data per kind per project (section 4).
   Cost if wrong: a second path for acts, which SAME-1 would flag as a review finding.
2. A check against a repository that may be behind answers `unknown`, never `refuted`, for absence; `pushed` is read from `refs/remotes/<remote>/<branch>`, never from local `refs/heads` (call 28).
   Cost if wrong: a correct claim shown as refuted, which is the one outcome that misleads.
3. Every new event kind is listed by exact name in `WORK_ITEM_EVENTS`; none starts with `task-` but `task-branch`, which is slice A's family through `TASK_EVENTS`; none moves `heads.rev`, the act events (`act-held`, `act-applied`, `act-approved`, `act-declined`, `act-reversed`) included, as step 2's `work-approved` (`ts/src/store/events.ts:45-49`).
   Cost if wrong: an agent's stale-head check fails after a task move it did not cause.
4. A findings move reads every qualifying review of the current entry, with `reviews: N`; a review comes from a different run than the work it reviews; a `committed` claim is checked against the task's own commits on a branch lodge assigned (calls 11, 26, and 29).
5. Usage is credited by stamping the step and entry on each run event and summing per-run deltas of the cumulative usage (call 14).
6. The start rules (section 3, "Start rules"); step 5 builds the table, its validation, and the answer, and step 4 enforces it.
7. No new package folder and no screenshot tooling: page work goes in `ts/src/api/page.js` and `ts/src/api/page.ts` as plain lists.
   Cost if wrong: step 3 rebuilds those lists, which it does anyway.
8. Waves are cut so no slice depends on another in its wave; each slice names its one-line registrations in shared files (section 7).
9. A decision from her words is the agent's own, carrying her quote, and becomes hers only through the existing `confirm` operation; a message the same, through its flagged row; one confirm path each (section 4; call 31).
10. "Reversible" is defined per kind of act in one table under one rule (section 4): a reversal is one write, restores the position before the move, is not an entry, and is not offered once a later event or a parent's move rests on the act; the held set is the three kinds that widen an agent's own rights, and `reopen` and `repository-change` are at once and flagged (F-5, F-6).
11. The hold rules, and every setting that decides which acts wait, change only through a held act, or for a person only by her own direct act; no at-once path (section 4).
12. A run's role comes from the workflow step it is started for, never from the starter (call 26).
13. `relay` goes through `ownTask` (section 4); one transaction rule covers every act: each moment of an act is one port write carrying an `ActStamp`, so a second apply, approve, confirm, or reverse writes nothing (section 4).
14. The default act rules are declared once (`DEFAULT_ACT_RULES`, W0); a kind absent from a stored row reads as its default, and `ruleFor` answers `hold` for `FIXED_HOLD` whatever is stored.
15. Confirm on a flagged message writes her own message in that thread; the tree and the export never show the agent's message as hers.
16. A self-registered session never holds a workflow role; a run with a role exists only when a workflow step starts it, its role comes from that step, and its token goes to the launched session; a project token can register a plain session, which makes no claim a step's role is needed for and cannot review (call 26).
17. `lodge` is a reserved role that `token-issue` refuses, and lodge's own writes carry `LODGE`, an actor no token produces.
18. W0 holds the shared types and helpers, so no wave 1 slice needs another (section 10).

### The planner's calls

1. **Syntax:** YAML as in section 3, read by `loadYaml` (`ts/src/core/yamlio.ts:77`).
   Cost if wrong: a second parser in A1, one slice.
2. **`acts: lodge` on the plan's `build` step:** lodge, not a person, moves a plan through build by `children_done`; the children's own steps name the agents.
   Cost if wrong: a role name in one default.
3. **Explicit `then` on review steps:** a review step's pass target is named, so `plan-review` passes to `build` past `plan-fix`, and the edge rule keeps it a list with back-edges (s-68mfam).
   Cost if wrong: none to data; the check of edges changes.
4. **One document per project and kind,** the whole text kept per version with the `seq` of its `workflow-set` event as its version; `lodge workflow history` lists them.
   Cost if wrong: a diff view later, not a data change.
5. **Adoption is explicit:** a project with no workflow keeps step 2's free-text step (s-81kf9s's default is what `lodge workflow adopt` writes when given no file); adoption places every open task at a step by a map from its free-text step, default the first step, and a done task at `done`.
   Cost if wrong: seeding new projects at creation is one line in the project operation.
6. **A workflow change** keeps a task at a step whose name is kept and moves a task at a removed step by the change's map, which must name every removed step that holds a task; the move's `skipped` lists steps passed.
7. **Artefact kinds** are step 2's closed list with `plan` added (W0); a document naming another kind is refused.
8. **`takes` is advisory and `gives` blocks** the move on (s-krdpxq): a missing input is shown, a missing output refuses the move with its reason.
   Cost if wrong: one condition in `settle`.
9. **One source of state:** on an adopted project, `step_positions` holds the step, and `Task.state` holds open or done; a move to `done` and a send-back from `done` write `task-done` and `task-reopened` in the same transaction as `step-moved` (W0's `writeTaskChange`), so the two never disagree; step 2's free-text `step` is not written on an adopted project and is shown only on an unadopted one (H1).
10. **What a go overrides:** a go moves on past a findings threshold or a `next` step, never past `children_done` with a child open and never past an unconfirmed `requires: checked` item; a `children_done` move takes the weakest basis among the children's last moves, in the order `reported` below `checked` below `go`, an unconfirmed relayed go and a move resting on a withdrawn check both counting as `reported`.
11. **Checklist checks:** `commit` (a commit named on the item by a run of this task at this step, reachable from the task's branch, and reachable neither from the base nor from the branch tip R2 recorded when that run started, so a sibling's earlier commit never counts; a run started before B1 fills `facts` recorded no tip, and the base alone bounds it), `pushed` (the branch at the remote holds that commit), `merged` (the branch is merged into its target), and `gate` (`unknown` until step 4).
12. **Local repositories only:** a project's repository is an absolute path on the server's disk, checked by the rule `exportTargetProblem` applies (`ts/src/app/export-rules.ts:11`); s-ts16f0 later replaces this setting with a task's code links (question F-1).
13. **Basis of a move:** `go` (a person's go, or a relayed go once confirmed; `StepMove.relayed` holds the held `seq`, and until `act-approved` the move counts as `reported`, read through `effectiveBasis`, A2), `reported` (a `next` start, a findings move, s-d0tvr8), or `checked` (lodge's own check; `StepMove.claims` lists the claim checks it rests on).
14. **Usage deltas:** one series per `(run, claudeSession)` ordered by `seq`; a delta is the current total minus the last total in that series, and if any counter drops, the current total counts as a fresh total; each delta goes to the step and entry stamped on its event; a report with unknown usage is counted apart, never as zero.
15. **Silent:** a run not ended with no heartbeat or report for longer than the project's `silent_after` minutes (default 30, 1 to 1440) is flagged silent (s-pekv90).
16. **Third fix round:** a task whose placement counts three or more entries into one fix step is flagged (s-47p36g); the flag is in the answers, the brief, and her waiting list if F-3 is yes.
17. **Settling:** lodge settles a task after a review upload, after a check, after a child's move to `done` (a workflow change's map moving a child to `done` included), each in its own transaction after the write that caused it, with the actor `LODGE`; a `Conflict` while settling is retried once, and a second one is answered as `settled: "conflict"` rather than swallowed.
18. **StepPosition entries:** a placement keeps the entry number at its step and the count of entries into every step, so fix rounds and stamps need no scan of moves; a reversal restores the counts stored before the reversed move and is not an entry (section 4).
19. **Who moves a task** is the actor table in B2; agents never move a task directly, only by a relayed act on a task `ownTask` allows; a step run, which moves a task at its start, is launched through step 4's `session-launch` with a `step` (R2), by a person or by an agent the start rules allow.
20. **A start's waiting item** is step 4's start item (`ts/src/app/start-items.ts`), carrying the step (R2); C1 shows it to the person `acts` names, or to the task's assignee if a person, else to the project's owner.
21. **Send-back targets:** `on_fail` when no target is named, else any step at or before the current one; from `done` it reopens the task (`reopen` act for an agent, at once and flagged, F-6).
22. **A send-back's or reopen's reason** is stored on the move (`StepMove.reason`) in the move's one write, and shown with the move by `task show` and the brief; on an unadopted project step 2's reopen still writes its reason as a thread message (merge1 report, step 4).
    Cost if wrong: the reason is not in the task's thread; a thread message in the move's transaction needs a store-level thread write taking `tx`.
23. **A go step's waiting item** is `go` in `WaitingItem` with `answers` naming the `go` and `back` operations (slice C1).
24. **The brief** gains the step, its inputs and outputs, the checklist with reported and checked side by side, the last moves, and the flags (C2).
25. **Start rules in step 5:** the document holds them and `startRuleProblems` answers them; they only narrow step 4's fixed rule, and bind only a launch with a `step` (R2), which B2's `StartGate` checks inside `Dispatch.launch`; a plain launch keeps step 4's fixed rule, and step 2's `mayRecordSession` governs only self-registered plain sessions, which hold no role; depth and `max_live` are counted as step 4 counts them, per chain.
    Cost if wrong: an agent the table would refuse starts a step run between R2's merge and B2's, through `ALLOW_ALL`; the run is still bounded by step 4's fixed rule and its start waits for her unless the `starts` setting is `at-once`.
26. **Run roles and qualifying reviews** (coordinator's ruling 16): a self-registered session (step 2's `session start`, from a person or a project token) and a plain launch have no role and no step; a step run is launched for a task and a step through `session-launch` (R2), and lodge sets its role to that step's `acts`; its token goes to the session through its runner, as step 4 sends every launched run's token, never to the agent that asked.
    A review qualifies only if a person uploaded it, or the step run started for this step and entry uploaded it with its own session token; a review uploaded with a project token naming a run, or by a plain session, is stored with uploader `null` and shown as reported, and moves nothing.
    A step run's step is fixed at its start, so it never reviews work it reported itself; a builder's session holds a builder run's token or a project token, neither of which uploads a qualifying review.
    Two paths remain, both for the author (F-7): a reviewer run's token handed to the session that did the build, which lodge cannot see, and a go relayed in her name at a review step, at once and flagged.
    Cost if wrong: a cloud session that holds only the project token cannot review until it is given a step run's token; `plan-review` asks for two reviews in the default.
27. **The `next` gate** refuses a start for the `then` step while `gives` lack a version at this entry or while a `requires: checked` item is unconfirmed, refuses a start for any other step but the current one, and refuses a child's start while its parent is not at its `children_done` step or an earlier sibling is not `done` (s-hke5m9); C1's `start` item is gated the same way.
28. **Outcomes** are `confirmed` and `unknown` only in step 5; `unknown` carries its reason (no repository set, `git` missing, the ref absent, the remote ref absent, a runner needed).
29. **A task's branch** is assigned by lodge when a plan is first placed, `lodge/<plan id>`, through a `branch` task change (`task-branch`) with the actor `LODGE`, whether the placement is at creation (`placeOnCreate`) or by adoption or a workflow change's map (B1); a child uses its plan's branch (s-hke5m9); a person may rename it through her own `task-branch` operation, and no agent can name it (W0 item 1).
    Cost if wrong: a branch pattern in one function.
30. **Process settings** per project: repository (absent), remote (`origin`), base branch (`main`), and `silent_after` (30), written by `process-set`; the act rules (section 4) apart, written only by `setActs` as `act-rules-set`.
31. **A decision from a person's words** is the agent's own decision with her quote, confirmed by `confirm`, with no held row; an agent's add with `decided_by` a person is refused, naming that form.
    Cost if wrong: none to data; a held path for decisions would be a second confirm path, which SAME-1 forbids.
    Not sure, verify first in Q1: that an agent decision carrying a `quote` passes `ts/src/core/check-state.ts:98-110`.

## 6. For the author

Each item: the question, the recommended answer, and its cost if wrong.
Section 4 settles which acts wait, their defaults, and attribution; F-5 and F-6 stay here because they are at once by the coordinator's ruling, against what a cautious reading of her rule would hold.
The "next step's start" trigger is built as s-3ysqhz is written (call 27), so spec I-3 is not here.

- **F-1 · Repositories:** may a project's repository only be a local path on the server's disk until step 6?
  Recommended: yes (call 12).
  Cost if wrong: claims answer `unknown` for projects whose code is elsewhere until step 6; a cloud session's commits are absent from the server's clone until fetched, so `committed` and `pushed` answer `unknown` in the cloud flow and a `requires: checked` step moves only on your go.
- **F-2 · Defaults against lodge's own process:** the default workflows have no recheck after a plan fix (the plan returns to `plan-review`) and no preflight scan before build; keep them as s-0tn1e8 and s-hke5m9 write them?
  Recommended: yes; a project that wants either sets its own document, and no spec edit is needed.
  Cost if wrong: one document edit per project, or an entry change and a default changed.
- **F-3 · Third fix round in your list:** does a task in its third fix round appear in your waiting list, not only on the task?
  Recommended: yes, as a `flag` item with no answer but a link.
  Cost if wrong: one item more or less in the list.
- **F-4 · A relayed go at a merge step:** s-xy6qte says no merge to main without a person's go; does a go an agent relays at a `merge` step count before you confirm it?
  Recommended: no; step 6 merges only on your own or a confirmed go, and step 5 records `relayed` on the move so it can tell.
  In step 5 such a go moves the plan to `done` at once, which Reverse undoes until a later event.
  Cost if wrong: a merge on words you did not mean as a go, reversible only by a revert.
- **F-5 · Repository change as widening:** your ruling holds only the three kinds that widen rights; pointing lodge's checks at another repository does not widen rights but can make a claim read `confirmed` against the wrong code.
  Recommended: keep it flagged as your ruling sets it; the flag shows the path, and a reversal turns the checks made under it `unknown` (section 4).
  Cost if wrong: checks confirmed against the wrong repository until you reverse it; and the moves made on those checks stand after the reversal (their basis shows `reported`), including a move past a `requires: checked` step, so you send such a task back by hand.
- **F-6 · Reopen at once:** step 2 lets only a person reopen a task (`ts/src/core/tasks.ts:115`, s-pyr5rx); under your rule a reopen relayed in your name does not widen an agent's rights, so it is done at once and flagged, and the store accepts a reopen carrying a relayed act (W0 item 1). Keep it so?
  Recommended: yes, the coordinator's ruling; s-pyr5rx's redraft (Q1) covers reopen with send-back.
  Cost if wrong: a task an agent reopened in your name stands reopened until you reverse it; holding it instead costs you one approval per reopen.
- **F-7 · Paths to passing one's own review:** a review counts only from you or from the reviewer step run's own token (call 26), but two paths remain. First, a step run's token goes to the session its runner starts, and lodge cannot see whether that token is handed on to the session that did the build. Second, a builder session can relay a go in your name at a review step, which passes the review at once, flagged in your list. Hold a relayed go at a step whose `moves_on` is a findings threshold?
  Recommended: no, as your rule says; the go counts as `reported` until you confirm it (call 13), a parent settles on it as `reported`, and merge waits for your own or a confirmed go (F-4).
  Cost if wrong: a task passes review on an agent's word until you reverse it; holding it costs you one approval per such go.
- **F-8 · Start rules narrow step 4's limits:** step 4 counts depth from 0 for a person's start and caps it at 2, and counts live runs per chain, capped at 4; should the document's `max_depth` and `max_live` only narrow those (0 to 2, 1 to 4, defaults 2 and 4), rather than widen them as the earlier defaults (`max_depth: 3`) would?
  Recommended: yes; a wider bound would need step 4's fixed rule changed, which is a runner decision, not a workflow one.
  Cost if wrong: a coordinator chain three deep cannot start, and you raise `MAX_DEPTH` in step 4's code.
- **F-9 · Plain sessions start no step run:** under the role table, a session with no role (a plain launch or a self-registered session) may start no step run; only you and step runs whose role the table lists may. Keep it so?
  Recommended: yes; a plain session still launches plain sessions under step 4's rule, which moves nothing.
  Cost if wrong: an agent you started by hand cannot start a reviewer step run for its own work, which is the separation call 26 wants.

## 7. Global constraints, shared files, and hand merges

### Rules every slice keeps

- Modules at most 300 lines, package folders flat, `core` and `app` pure, adapters importing only `app` and `core`, child processes only in `git` (`ts/tests/structure/table.ts`); knip runs with `includeEntryExports`.
- Test first: each slice names its first failing test, and the builder sees it fail before writing the code.
- No secrets in files or env; no real `claude` or `codex`; fixtures synthetic.
- Every new event kind joins `WORK_ITEM_EVENTS` (`ts/src/store/events.ts:60-71`) by exact name and leaves `heads.rev` alone (coordinator's ruling 3); a test per slice asserts the head after its events.
- Two migrations: S1's, adding four tables, and R2's, adding a `step` column to step 4's `start_items`; the one merged first is 13 and the other 14, each moving the version pins at `ts/tests/store/database.test.ts:47,207` (and the `13` written at line 53) and S1 adding its tables to the rewind at line 251; every other new field lives in an event body and a row's JSON body (findings, stamps); a held row's `state` uses the existing column (`ts/src/store/schema.ts:36`) with new values.
- Builds go to Codex (d-bc5jk7), briefs by `docs/codex-briefs.md`.

### Registrations in shared files, by slice

Each is one line, or one entry, and the coordinator unions them at the wave's merge.
A slice's new verbs live in its own file, `ts/src/cli/task-verbs-<slice>.ts` or `ts/src/cli/workflow-verbs.ts`, exporting its part of the verb group and its dispatch, so `grammar-tasks.ts` (148 lines) and `tasks.ts` gain one spread and one case per slice, never a block.

| Shared file | Slice and line |
|---|---|
| `ts/src/store/events.ts` (`WORK_ITEM_EVENTS`; `rebuild`'s clears) | W0: the five act kinds; S1: `workflow-set`, `step-placed`, `step-moved`, `claim-checked`, `process-set`, `act-rules-set`, and four clears |
| `ts/src/store/schema.ts` | S1: a migration and four `Tables` entries; R2: a migration adding `start_items.step` |
| `ts/src/api/operations.ts` (agent operation spread) | P1: `relay`, `held-counts`; B1: `workflow-*`, `may-start`; B2: none (agents move only by relay); B3: `task-check`; B4: `task-usage`, `task-flags` |
| `ts/src/api/person.ts` (`isPersonOperation` and `personOperation`, `ts/src/api/person.ts:25-47`) | one `isXOperation` line and one `if` per slice, its operations and fields in its own file as step 4's `ts/src/api/start-items.ts` does: P1 `rules-set`; H1 `task-branch` (two in wave 1, unioned); B1 `workflow-set`, `workflow-adopt`, `settings-set`; B2 `go`, `back` |
| `ts/src/api/acts.ts` (`ACT_HANDLERS`, created by P1) | P1: `rules-change`; B1: `workflow-change`, `start-rules-change`, `repository-change`, `settings-change`; B2: `go`, `send-back`, `reopen`; Q1: `message` |
| `ts/src/api/options.ts` (`ApiOptions`) | W0 declares `workflow` and `facts`; B1 and B3 fill them where `ApiOptions` is built |
| `ts/src/cli/grammar-data.ts` (`GROUPS`, `TOP_HELP`) | B1: `workflow: WORKFLOW` and its `TOP_HELP` line; P1: `held: HELD` and its line |
| `ts/src/cli/grammar-tasks.ts` (`TASKS`, `TaskCommand`) | one spread each: B2 (`go`, `back`), B3 (`check`), B4 (`usage`, `flags`) |
| `ts/src/cli/tasks.ts` (dispatch cases; `task show`) | one case each for the slices above; C2: one call to its `task-show-steps.ts` |
| `ts/tests/cli/grammar-tasks.test.ts:96` (pinned verbs) | the same verbs as the row above |
| `ts/tests/cli/grammar.test.ts:164` and `ts/tests/e2e/help-lists-every-command.test.ts` (pinned groups) | P1: `held`; B1: `workflow` |
| `ts/src/app/waiting-across.ts` (245 lines; `WaitingKind`) | P1 first moves `heldItem` into `ts/src/app/held-items.ts` and adds the act branch there; C1: `go` and `flag` in `WaitingKind`, their items from a `withSteps` source in its own file |
| `ts/src/main.ts` (where `ApiOptions` and the stores are built) | B1: `workflow`, `facts`, `placeOnCreate`, `ACT_HANDLERS`; B2: the real `StartGate` |
| `ts/src/core/index.ts`, `ts/src/app/index.ts` (front doors) | every slice its new exports |

### Hand merges and knip exits

- At each wave's merge the coordinator unions the rows above, then writes the task verbs into `TOP_HELP`'s `task` line at the wave 2 and wave 3 merges, so no slice edits that line.
- An export used only by a later wave is unused at its own wave's merge; its slice marks it `/** @public */` (knip's `includeEntryExports` reports an unused export of an `entry` file too, so an `entry` line silences nothing), and the slice that first calls it removes the tag, so the knip check passes on every merged tree.
- `sh scripts/check-ts.sh` (biome, tsc, depcruise, knip, and `bun test` with the structure and e2e tests) runs on each merged tree before the push.

## 8. Migration and replay

- S1's migration adds four tables:
  - `workflows(project, kind, seq, body)` keyed by `(project, kind, seq)`, the whole document text and its parsed form in `body`;
  - `step_positions(project, task, body)` keyed by `(project, task)`, since task IDs are unique per project only, as step 2's `tasks` table is keyed (`ts/src/store/schema.ts:151`);
  - `claim_checks(project, seq, task, body)` keyed by `(project, seq)` and indexed on `(project, task)`;
  - `process_settings(project, body)` keyed by `project`.
- `rebuild` clears the four tables with the others and replays every event in `seq` order (`ts/src/store/events.ts`); the new apply functions read only the event body and the rows written before it, so replay gives the same rows.
- A project with no `workflow-set` event is unadopted and behaves as step 2 built it.
- A `held` event stored before P1 is a record-add kind with a `HeldAdd` or `HeldMessage` body; it replays as an `open` row, and `approve` treats it as today (`ts/src/app/held.ts:26-56`), so Q1 changes nothing for drafts already waiting.
- An act's row is written by `act-held` and its `state` set only by the act events' apply functions, so replay gives the same states; a reversal is a `step-moved` with `reverses`, whose apply restores the position stored in the reversed move's body, so replay gives the same entry counts.
- Act rules stored before a kind existed read that kind's declared default (`ruleFor`).
- A `review` artefact uploaded before R1 has `findings: null` and never qualifies for a findings move (section 3).
- A run event stored before R2 has no stamp and no step, and a start item stored before R2 reads `step` null as a plain start; its usage is counted as unstamped only, credited to no step, and the run has no role and uploads no qualifying review.
- D1's rebuild test compares every projection before and after `rebuild` on a store that holds old-form and new-form events.

## 9. Security note

- Person operations stay on the passkey cookie and `Origin` (`ts/src/api/auth.ts:12`, `ts/src/api/session.ts:14`, `ts/src/api/http.ts:85`); the command still sends only an agent token, so an agent reaches a person's act only through `relay`, which records the agent as actor.
- An agent cannot widen its rights: changing the workflow, the start rules, or the act rules is always held, `ruleFor` reads them as `hold` whatever is stored or absent, the store refuses `at-once` for those three whoever writes, and no settings change carries the act rules (section 4).
- `relay` limits a session token to its own task through `ownTask` and refuses it every project-scoped act (section 4).
- A run with a role exists only when it is launched for a step (R2), by a person or by an agent the start rules allow, and its role comes from the step; a self-registered session, from a person or a project token, holds no role, and a review uploaded with a project token or by a plain session qualifies for nothing (call 26).
  What stays unproven, put to her as F-7: that the session given a reviewer run's token is not the one that did the build, and a go relayed in her name at a review step, which stands at once and flagged.
- Lodge's own writes carry `LODGE`, an actor kind no token produces, and `token-issue` refuses the role `lodge` (H1), so no token's writes read as lodge's.
- A `committed` claim counts only commits made on lodge's branch after the run started (calls 11 and 29); a commit's author is not checked.
- A flagged act is shown to the person at once with its before and after, and its reversal refuses on `Conflict` rather than overwriting; every moment of an act is one write carrying an `ActStamp`, so no act half-exists and none applies twice.
- A held act's `apply` re-checks at approval that `person` is a member and that the act is allowed in the state then current, so a held act approved later cannot apply to a state it was not checked against.
- Git runs only in `ts/src/git/` through `attempt` (`ts/src/git/run.ts`), with refs passed after `--end-of-options` and checked by `git check-ref-format` before use; a repository path is absolute and checked by the `exportTargetProblem` rule; no shell is used.
- `may-start`, `task-check`, `task-usage`, `task-flags`, and `held-counts` read only; `task-check` writes only `claim-checked` rows and never writes to a repository.
- Words in a relay are stored and shown as text, never as markup; the page escapes them as it escapes every field today (`ts/src/api/page.js`).

## 10. Waves and slices

16 slices in five waves, wave 0 the coordinator's own commit.
A slice depends only on slices of earlier waves and on wave 0's types and ports; within a wave, slices share only the one-line registrations of section 7.

| Wave | Slices |
|---|---|
| 0 | W0 (coordinator: shared types, ports, and helpers) |
| 1 | A1 document, A2 progress engine, S1 store, G1 git facts, P1 held and flagged acts, R1 findings, R2 runs, H1 task seams |
| 2 | B1 workflow operations, B2 moves, B4 usage and flags, Q1 drafts to the flagged rule |
| 3 | B3 claims, C1 waiting items and page, C2 brief and `task show` |
| 4 | D1 end to end, the guide, and rebuild |

Every slice names how it is reached; no export lacks a caller by the end of wave 4 (build review B-5).

### W0 · Shared types, ports, and helpers (coordinator, before wave 1)

W0 runs on `main` after step 4's merge, and first diffs section 2 against it.
It holds everything two wave 1 slices would otherwise share, so no wave 1 slice needs another (recheck 2, W-1):

1. `ts/src/core/tasks.ts`: export `TaskState` (lines 5 and 6); `Task` gains `branch: string | null` (an old row reads `null`), `TaskChange` gains `{ change: "branch"; id; branch }`, folded by `changedTask`; `taskRefusal`'s fourth argument becomes `TaskChanger` (`"person" | "lodge" | "relayed" | "agent"`, where it was `byPerson: boolean`), which refuses a `branch` change but from `person` or `lodge`, and a `reopened` change but from `person` or `relayed` (`ts/src/core/tasks.ts:115`).
2. `ts/src/store/task-events.ts`: `branch: "task-branch"` in `TASK_EVENTS`.
3. `ts/src/core/usage.ts`: `TokenCounts` and `Usage` moved from `ts/src/app/run-model.ts:3-10`, every importer (`app/runs.ts`, `hook/usage.ts`, `hook/report.ts`, `cli/sessions.ts`) importing them from `#core` (build review I-4).
4. `ts/src/app/artefacts.ts`: `ArtefactKind` gains `PLAN: "plan"` (step 2's list lacks it, `ts/src/app/artefacts.ts:9-15`).
5. `ts/src/store/tasks.ts`: `SqliteTasks.change`'s transaction body after `touchHead` (from line 61) extracted unchanged into `writeTaskChange`, which maps its writer and `relayed` to the `TaskChanger` (`LODGE` to `lodge`; a person to `person`; an agent to `relayed` when `relayed`, else `agent`), and the hook type declared; the existing tests are the guard.
6. `ts/src/core/workflow.ts`: the types below, `DEFAULT_ACT_RULES`, and `ruleFor`, with the test `absent_or_stored_at_once_never_means_at_once_for_fixed_hold`.
7. `ts/src/app/ports.ts`: the constant `LODGE` (`{ kind: "lodge" }`) and `Writer = Actor | typeof LODGE`; `Actor` itself is unchanged, so no token's actor and no actor-gated path (`ownTask`, `mayRecordSession`, `startRules`, `held`'s owner check) ever sees lodge; `actorText` takes a `Writer` and answers `server` for `LODGE`, the actor text step 4 already writes for lodge's own events (`ts/src/app/dispatch-runs.ts:38`, `ts/src/store/start-item-events.ts:11`); `HeldAct`, `HeldState`, `Held.state`, and `ActStamp`, declared in `ts/src/app/act-model.ts`, with `HeldAct` not yet a member of `HeldDraft` (P1 joins it, with the act branches of `hold` and `held`); the `Store` port gains `mark(stamp, reason)`, built in W0 on the three stores (`ts/src/store/sqlite-store.ts`, `ts/tests/app/fakes.ts`, `ts/tests/store/interleaving.ts`) through `stampAct`.
8. `ts/src/store/act-events.ts`: the five act kinds and their apply functions (`act-held` inserts the row `open`; each other kind sets the state its table row names), registered in `WORK_ITEM_EVENTS` by one spread, and `stampAct(tx, project, by, at, stamp, reason)`, which checks the row is at `from`, appends `event` in `tx`, and answers `already` otherwise; tests `a_stamp_from_the_wrong_state_writes_nothing` and `act_events_leave_the_head_alone`.
9. `ts/src/app/workflow-ports.ts`: the ports below, with `ALLOW_ALL`.
10. `ts/src/api/options.ts`: `ApiOptions.workflow` and `ApiOptions.facts`, both optional.

Every write port below takes a `Writer`, so lodge's settling writes as `LODGE`; an export no W0 caller uses is marked `/** @public */` until its first slice (section 7).

```ts
export type AfterTaskChange = (
  tx: Transaction<Tables>,
  project: string,
  writer: Writer,
  change: TaskChange,
  task: Task,
) => Promise<void>;
export async function writeTaskChange(
  tx: Transaction<Tables>,
  project: string,
  writer: Writer,
  change: TaskChange,
  clock: Clock,
  relayed: boolean,
): Promise<Task>;
export type HeldState = "open" | "flagged" | "approved" | "declined" | "reversed";
export interface ActStamp {
  readonly seq: number;
  readonly event: "act-applied" | "act-approved" | "act-declined" | "act-reversed";
  readonly from: "open" | "flagged";
}
export function stampAct(tx: Transaction<Tables>, project: string, by: string, at: string, stamp: ActStamp, reason: string | null): Promise<"done" | "already">;
```

Item 6, types only but for two declarations, importing `TaskKind` and `TaskState` from `./tasks.ts` (build review B-2):

```ts
import { type TaskKind, TaskState } from "./tasks.ts";
import type { TokenCounts } from "./usage.ts";

export const END_STEP = TaskState.DONE;
export type PersonRole = "owner" | "member";
export type Acts =
  | { readonly kind: "person-role"; readonly role: PersonRole }
  | { readonly kind: "person"; readonly name: string }
  | { readonly kind: "lodge" }
  | { readonly kind: "agent"; readonly role: string };
export type Severity = "blocking" | "important" | "minor";
export type MovesOn =
  | { readonly kind: "go" }
  | { readonly kind: "next" }
  | { readonly kind: "findings"; readonly above: "important" | "minor" | "none" }
  | { readonly kind: "children-done" };
export type ClaimKind = "commit" | "pushed" | "merged" | "gate";
export interface ChecklistItem {
  readonly item: string;
  readonly check: ClaimKind | null;
}
export interface Step {
  readonly name: string;
  readonly acts: Acts;
  readonly movesOn: MovesOn;
  readonly reviews: number;
  readonly starts: "lodge" | "suggest" | "hand";
  readonly runsOn: string;
  readonly takes: readonly string[];
  readonly gives: readonly string[];
  readonly onFail: string | null;
  readonly then: string;
  readonly checklist: readonly ChecklistItem[];
  readonly requires: "reported" | "checked";
}
export interface StartRules {
  readonly mayStartRoles: Readonly<Record<string, readonly string[]>>;
  readonly maxDepth: number;
  readonly maxLive: number;
}
export interface Workflow {
  readonly kind: TaskKind;
  readonly steps: readonly Step[];
  readonly start: StartRules;
}
export interface StoredWorkflow {
  readonly project: string;
  readonly version: number;
  readonly text: string;
  readonly workflow: Workflow;
  readonly by: string;
  readonly at: string;
}
export interface WorkflowProblem {
  readonly step: string | null;
  readonly message: string;
}
export type Basis = "go" | "reported" | "checked";
export interface StepPosition {
  readonly task: string;
  readonly kind: TaskKind;
  readonly step: string;
  readonly entry: number;
  readonly entries: Readonly<Record<string, number>>;
  readonly since: string;
}
export interface StepMove {
  readonly task: string;
  readonly from: string | null;
  readonly to: string;
  readonly entry: number;
  readonly basis: Basis;
  readonly by: string;
  readonly reason: string | null;
  readonly skipped: readonly string[];
  readonly relayed: number | null;
  readonly claims: readonly number[];
  readonly rests: readonly number[];
  readonly reverses: number | null;
  readonly at: string;
}
export type Outcome = "confirmed" | "unknown";
export interface ClaimCheck {
  readonly task: string;
  readonly step: string;
  readonly entry: number;
  readonly item: string;
  readonly kind: ClaimKind;
  readonly outcome: Outcome;
  readonly reason: string;
  readonly settings: number;
  readonly withdrawn: boolean;
  readonly at: string;
}
export interface Finding {
  readonly severity: Severity;
  readonly text: string;
}
export interface ReviewVersion {
  readonly version: number;
  readonly step: string | null;
  readonly entry: number | null;
  readonly uploader: { readonly person: string } | { readonly run: string; readonly role: string | null; readonly step: string | null; readonly entry: number | null } | null;
  readonly findings: readonly Finding[] | null;
}
export const ActKind = {
  WORKFLOW: "workflow-change",
  START_RULES: "start-rules-change",
  RULES: "rules-change",
  GO: "go",
  SEND_BACK: "send-back",
  REOPEN: "reopen",
  REPOSITORY: "repository-change",
  SETTINGS: "settings-change",
  MESSAGE: "message",
} as const;
export type ActKind = (typeof ActKind)[keyof typeof ActKind];
export type ActRule = "hold" | "at-once";
export const FIXED_HOLD: ReadonlySet<ActKind> = new Set([ActKind.WORKFLOW, ActKind.START_RULES, ActKind.RULES]);
export interface ProcessSettings {
  readonly repository: string | null;
  readonly remote: string;
  readonly base: string;
  readonly silentAfter: number;
}
export type ActRules = Readonly<Record<ActKind, ActRule>>;
export type StoredActRules = Partial<ActRules>;
export const DEFAULT_ACT_RULES: ActRules;
export function ruleFor(rules: StoredActRules, kind: ActKind): ActRule;
export interface UsageDelta {
  readonly run: string;
  readonly claudeSession: string;
  readonly seq: number;
  readonly step: string | null;
  readonly entry: number | null;
  readonly total: TokenCounts | null;
}
export interface UsageTotal {
  readonly step: string;
  readonly entry: number;
  readonly counts: TokenCounts;
  readonly unknownReports: number;
  readonly unstamped: number;
}
export type Flag =
  | { readonly kind: "silent"; readonly run: string; readonly since: string }
  | { readonly kind: "fix-round"; readonly step: string; readonly round: number };
```

`StepMove.rests` lists the `seq`s of the child moves a `children_done` move rested on, and `reverses` the `seq` of the move a reversal undoes.
`ruleFor` answers `hold` for a kind in `FIXED_HOLD` whatever is stored, else the stored rule, else `DEFAULT_ACT_RULES[kind]`; `DEFAULT_ACT_RULES` is `hold` for the three fixed kinds and `at-once` for the other six.
`ReviewVersion.uploader` is `null` for a review whose uploader is neither a person nor a step run (call 26).

Item 9, `ts/src/app/workflow-ports.ts`, every method taking `project` first; a write that takes `stamp` follows the transaction rule (section 4):

```ts
export interface Workflows {
  current(project: string, kind: TaskKind): Promise<StoredWorkflow | null>;
  history(project: string, kind: TaskKind): Promise<readonly StoredWorkflow[]>;
  set(project: string, writer: Writer, text: string, workflow: Workflow, map: Readonly<Record<string, string>>, stamp: ActStamp | null): Promise<StoredWorkflow | "already">;
}
export interface Positions {
  of(project: string, task: string): Promise<StepPosition | null>;
  all(project: string): Promise<readonly StepPosition[]>;
  moves(project: string, task: string): Promise<readonly StepMove[]>;
  move(project: string, writer: Writer, move: StepMove, task: TaskChange | null, stamp: ActStamp | null): Promise<StepPosition | "already">;
  restore(project: string, writer: Writer, move: number, reason: string, stamp: ActStamp | null): Promise<StepPosition | "already">;
}
export interface Claims {
  record(project: string, writer: Writer, check: ClaimCheck): Promise<void>;
  of(project: string, task: string): Promise<readonly ClaimCheck[]>;
}
export interface Settings {
  of(project: string): Promise<ProcessSettings & { readonly seq: number }>;
  set(project: string, writer: Writer, settings: ProcessSettings, withdrawFrom: number | null, stamp: ActStamp | null): Promise<ProcessSettings | "already">;
  acts(project: string): Promise<StoredActRules>;
  setActs(project: string, writer: Writer, rules: StoredActRules, stamp: ActStamp | null): Promise<StoredActRules | "already">;
}
export interface GitFacts {
  commitOn(repository: string, sha: string, branch: string, base: string, startTip: string | null): Promise<FactAnswer>;
  tip(repository: string, branch: string): Promise<string | null>;
  pushed(repository: string, remote: string, branch: string, sha: string): Promise<FactAnswer>;
  merged(repository: string, branch: string, into: string): Promise<FactAnswer>;
}
export type FactAnswer = { readonly outcome: Outcome; readonly reason: string };
export interface StepStart {
  readonly project: string;
  readonly actor: Actor;
  readonly task: Task;
  readonly step: string;
  readonly depth: number;
  readonly live: number;
}
export interface StartGate {
  beforeStart(start: StepStart): Promise<readonly string[]>;
  started(start: StepStart, run: string): Promise<void>;
}
export interface ActHandler {
  readonly scope: "task" | "project";
  check(project: string, actor: Actor, payload: unknown): Promise<readonly string[]>;
  apply(project: string, actor: Actor, payload: unknown, stamp: ActStamp): Promise<ActEffect | "already">;
  reversible(project: string, effect: ActEffect): Promise<string | null>;
  reverse(project: string, actor: Actor, effect: ActEffect, reason: string, stamp: ActStamp): Promise<"done" | "already">;
}
export interface ActEffect {
  readonly before: unknown;
  readonly after: unknown;
}
export const ALLOW_ALL: StartGate;
```

`ALLOW_ALL` is the gate R2 wires until B2 replaces it; its `beforeStart` answers `[]` and its `started` does nothing.
`StepStart` is what `Dispatch.launch` knows once step 4's `startRules` allowed a launch with a `step`: the asker (a person, or the agent whose `role` is the asking run's role), the task, the step, the verdict's `depth`, and the chain's live count from `Placements.counts`; B2's gate answers `startRuleProblems` on it and the `next` gate (call 27).
`Settings.set`'s `withdrawFrom` names a settings version: the write also marks withdrawn every claim check run under that version or a later one with the same repository.

Item 10: `ApiOptions` gains two optional fields, so later slices read them without depending on the slice that fills them; B1 fills both where `ApiOptions` is built.

```ts
export interface WorkflowStores {
  readonly workflows: Workflows;
  readonly positions: Positions;
  readonly claims: Claims;
  readonly settings: Settings;
}
readonly workflow?: WorkflowStores;
readonly facts?: GitFacts;
```

### Wave 1

#### A1 · The document

- Files: `ts/src/core/workflow-doc.ts` (`parseWorkflow`), `ts/src/core/workflow-check.ts` (`checkWorkflow`), `ts/src/core/workflow-defaults.ts` (the two defaults as text and parsed).
- Signatures:

```ts
export function parseWorkflow(text: string): Workflow | readonly WorkflowProblem[];
export function checkWorkflow(workflow: Workflow): readonly WorkflowProblem[];
export const DEFAULT_PLAN: string;
export const DEFAULT_TASK: string;
export function defaultWorkflow(kind: TaskKind): Workflow;
```

- Builds section 3's form, defaults, and every refusal under "Validation", with `then` defaulted (a defaulted `then` counts as naming its step for the edge rule) and `runs_on` defaulted to `any-runner`; `lodge` as a role name under `start` is refused.
- First failing test: `tests/core/workflow-doc.test.ts` `the_default_plan_parses_and_checks_clean`, then one test per refusal.
- Reached by: B1 (`workflow set`, `adopt`); A2's tests build `Workflow` literals and do not import A1.

#### A2 · The progress engine

- Files: `ts/src/core/progress.ts` (`successor`, `settle`, `goMove`, `sendBack`), `ts/src/core/progress-gate.ts` (`nextStartProblems`), `ts/src/core/workflow-starts.ts` (`startRuleProblems`), `ts/src/core/usage-deltas.ts` (`usageTotals`), `ts/src/core/flags.ts` (`flagsOf`).
- Signatures:

```ts
export interface TaskFacts {
  readonly position: StepPosition;
  readonly step: Step;
  readonly reviews: readonly ReviewVersion[];
  readonly gives: ReadonlySet<string>;
  readonly checks: readonly ClaimCheck[];
  readonly children: readonly { readonly position: StepPosition; readonly lastMove: number | null; readonly lastBasis: Basis | null }[];
}
export type Settled =
  | { readonly kind: "stay"; readonly why: readonly string[] }
  | { readonly kind: "move"; readonly to: string; readonly basis: Basis; readonly skipped: readonly string[]; readonly rests: readonly number[] };
export function successor(workflow: Workflow, step: string): string;
export function settle(workflow: Workflow, facts: TaskFacts): Settled;
export function goMove(workflow: Workflow, facts: TaskFacts): Settled;
export function sendBack(workflow: Workflow, from: string, target: string | null): string | WorkflowProblem;
export function nextStartProblems(workflow: Workflow, facts: TaskFacts, step: string): readonly string[];
export function effectiveBasis(move: StepMove, relayedState: "open" | "flagged" | "approved" | "declined" | "reversed" | null): Basis;
export function startRuleProblems(rules: StartRules, starter: { readonly person: boolean; readonly role: string | null; readonly depth: number }, role: string, live: number): readonly string[];
export function usageTotals(deltas: readonly UsageDelta[], start: { readonly step: string; readonly entry: number }): readonly UsageTotal[];
export function flagsOf(position: StepPosition, fixSteps: ReadonlySet<string>, runs: readonly { readonly run: string; readonly last: string }[], now: Date, silentAfter: number): readonly Flag[];
```

- `starter.person` is a person, who may start any role; an agent starter with `role` null is a plain session, which may start no step run; `depth` is the new run's depth as step 4 counts it and `live` the chain's runs not ended; `startRuleProblems` answers the reasons a start is refused, empty when allowed; step 4's `startRules` and step 2's `mayRecordSession` in `app` are left as they are (call 25).
- Builds calls 10, 13, 14, 16, 18, 21, 25 to 27, and section 3's meanings; `lastBasis` is what `effectiveBasis` answered for the child's last move, and a `children_done` move's `rests` lists the children's last moves.
- First failing test: `tests/core/progress.test.ts` `one_review_above_minor_sends_back_although_another_passes`, then `a_go_never_passes_children_done_with_a_child_open`, `send_back_reaches_any_earlier_step`, `a_children_move_takes_the_weakest_basis`, `an_unconfirmed_relayed_go_counts_as_reported`, and for usage `a_counter_drop_starts_a_fresh_total`.
- Reached by: B2, B4, C2.

#### S1 · The store

- Files: `ts/src/store/workflows.ts` (`SqliteWorkflows implements Workflows`), `ts/src/store/positions.ts` (`SqlitePositions implements Positions`, and `placeOnCreate: AfterTaskChange`), `ts/src/store/claims.ts`, `ts/src/store/process-settings.ts`, `ts/src/store/workflow-events.ts` (the apply functions); registrations in section 7.
- `SqlitePositions.move` writes `step-moved` and, when `task` is given, calls `writeTaskChange` in the same transaction (planner's call 9, build review I-6).
- `placeOnCreate` places a new task at its workflow's first step when the project is adopted, inside `SqliteTasks.change`'s transaction once H1 calls the hook.
- `SqliteWorkflows.set` writes `workflow-set` and the moves of the map in one transaction; it refuses a map that misses a removed step holding a task.
- Every write that takes a `stamp` calls W0's `stampAct` inside its own transaction before the effect, and writes nothing when it answers `already` (section 4, the transaction rule).
- `step-moved`'s body holds the position before the move; `restore` writes `step-moved` with `reverses`, restoring that position (step, entry, entry counts), and for a reopen's reversal `task-done` through `writeTaskChange` in the same transaction.
- `Settings.set` writes `process-set`, and with `withdrawFrom` also marks withdrawn the claim checks run under that version or a later one with the same repository, in the same transaction; `setActs` writes `act-rules-set` and refuses `at-once` for `FIXED_HOLD`.
- `placeOnCreate` assigns a new plan's branch `lodge/<plan id>` through W0's `branch` change with the actor `LODGE`.
- First failing test: `tests/store/positions.test.ts` `a_move_to_done_and_task_done_are_one_transaction`, then `new_kinds_leave_the_head_alone`, `a_relayed_move_and_its_act_applied_are_one_transaction`, `a_reversal_and_its_act_reversed_are_one_transaction`, `a_reversal_restores_the_entry_counts`, `setacts_refuses_at_once_for_fixed_hold`, `a_repository_withdrawal_reaches_later_versions_with_the_same_repository`, and `rebuild_gives_the_same_rows`.
- Reached by: B1, B2, B3, B4.

#### G1 · Git facts

- Files: `ts/src/git/facts.ts`.

```ts
export function gitFactsWith(env: Readonly<Record<string, string>>): GitFacts;
export const gitFacts: GitFacts;
```

- `commitOn`: `rev-parse --git-dir` in the repository, then `resolveRev` for the commit, branch, and base (`ts/src/git/run.ts`); confirmed when `merge-base --is-ancestor sha branch` exits 0, and `merge-base --is-ancestor sha base` and, when `startTip` is set, `merge-base --is-ancestor sha startTip` both exit 1.
- `tip`: `resolveRev` of `refs/heads/<branch>`, null when absent.
- `pushed`: reads `refs/remotes/<remote>/<branch>`; confirmed when it holds `sha` as an ancestor; absent answers `unknown` with "the remote ref is not in this clone".
- `merged`: confirmed when the branch tip is an ancestor of `into`.
- Every exit code is mapped: 0 and 1 as above, any other code `unknown` with git's first stderr line, and `GitMissing` `unknown` with "git is not installed"; nothing answers `refuted` (coordinator's ruling 2).
- First failing test: `tests/git/facts.test.ts` `a_commit_only_on_main_is_not_on_the_task_branch`, on a temporary repository with `gitFactsWith` and a scrubbed env.
- Reached by: B3.

#### P1 · Held and flagged acts

- Files: `ts/src/app/acts.ts` (`relayAct`, `heldCounts`), `ts/src/app/act-apply.ts` (`applyHeldAct`, `reverseFlagged`), `ts/src/app/held.ts` (`approve` and `decline` gain the act branch), `ts/src/app/present-held.ts` (an act's question: the act, the task or project, her words, and `before` and `after`), `ts/src/app/held-items.ts` (`heldItem` moved out of `ts/src/app/waiting-across.ts`, which is 245 lines, with its act branch: question from `presentHeld`, `about` the task, the state; recheck I-9), `ts/src/store/sqlite-store.ts`, `ts/tests/app/fakes.ts`, and `ts/tests/store/interleaving.ts` (`held()` answering `open` and `flagged` rows; `mark` is W0's), `ts/src/api/acts.ts` (`ACT_HANDLERS`, the `relay` and `held-counts` fields), `ts/src/api/page.js` `hold()` (Confirm and Reverse labels on a flagged row, "no longer reversible: send back instead" when `reversible` answers a reason), `ts/src/cli/held-verbs.ts` (`lodge held counts`); the person operation `rules-set`.

W0 declares `HeldAct`, `HeldState`, `Held.state`, and `ActStamp`; P1 adds:

```ts
export interface HeldAct {
  readonly kind: "act";
  readonly project: string;
  readonly act: ActKind;
  readonly person: string;
  readonly task: string | null;
  readonly words: string;
  readonly where: string;
  readonly when: string | null;
  readonly payload: unknown;
}
export type ActHandlers = Partial<Readonly<Record<ActKind, ActHandler>>>;
export function relayAct(w: Wiring, handlers: ActHandlers, settings: Settings, draft: HeldAct): Promise<{ readonly seq: number | null; readonly state: HeldState | null; readonly problems: readonly string[] }>;
export function heldCounts(w: Wiring, project: string): Promise<readonly HeldCount[]>;
export interface HeldCount {
  readonly act: string;
  readonly waiting: number;
  readonly settled: number;
  readonly waitedMinutes: number;
  readonly flagged: number;
  readonly confirmed: number;
  readonly reversed: number;
  readonly minutesToConfirm: number;
}
```

- Builds section 4's mechanism with the `rules-change` handler; a kind with no handler yet keeps its rule, and a relay of it answers "nothing handles this act yet".
- `relay` refuses, writing nothing, in the order of section 4: not a member, `ownTask` refusing a task act or a work-item thread message (step 2's helper), a session token on a project act, then the handler's `check`; it reads the rule through `ruleFor` only.
- `heldCounts` counts an `open` row's wait in `waitedMinutes` and a `flagged` row's time to Confirm in `minutesToConfirm`, never both (recheck, Also seen).
- `approve(w, seq, replay)` keeps one path and `decline` the other, each one write by section 4's table: an `open` act row is applied as the person with `act-approved`; a `flagged` row is marked `act-approved` (for a message, the handler writes her message); `decline` marks an open act `act-declined` or reverses a flagged one with `act-reversed`, both with a reason, and is refused on a flagged row whose `reversible` answers a reason (build review I-11).
- A failed at-once apply marks the row `act-declined` with "could not apply" (section 4).
- `rules-set` is her direct operation, and the `rules-change` handler is the agent's only way.
- First failing test: `tests/app/acts.test.ts` `a_flagged_act_is_current_at_once_and_reversed_on_decline`, then `a_session_token_relays_nothing_on_another_task`, `a_second_apply_of_one_relayed_act_writes_nothing`, `a_stored_at_once_for_workflow_change_still_holds`, `a_failed_at_once_apply_waits_on_no_one`, `a_flagged_row_stays_in_her_list`, `a_relayed_go_and_its_confirm_leave_the_head_alone`, and `a_held_row_stored_before_p1_replays_open`.
- Reached by: `relay` from the command (`--by` on B1's and B2's verbs), the page, `rules-set`, and `lodge held counts`.

#### R1 · Findings on the review upload

- Files: `ts/src/core/findings.ts` (`parseFindings`); step 2's upload, `ProjectArtefacts.add` (`ts/src/app/artefacts.ts`), its operation `artefact-add` (`ts/src/api/artefacts.ts`), and its store.

```ts
export function parseFindings(text: string): readonly Finding[] | readonly WorkflowProblem[];
```

- A review's findings are the items under level-2 headings `Blocking`, `Important`, and `Minor`, each item a line starting `- ` or a level-3 heading; a review with none says `No findings.` under any of them or alone.
- The upload of a `review` stores `findings`, the uploader, and the step and entry of the task at upload; the uploader is the person, or the run of the session token that uploads, and is `null` for an upload with a project token naming a run (call 26); the run's role, step, and entry are joined by B2 from R2's `runPlace`, so R1 needs nothing of R2.
- A `review` that does not parse is refused with its problems (build review B-4, spec review I-7).
- First failing test: `tests/core/findings.test.ts` `a_review_with_one_important_item_parses`, then `tests/app/artefacts.test.ts` `a_review_upload_stores_its_findings_and_uploader` and `a_review_uploaded_with_a_project_token_has_no_uploader_run`.
- Reached by: `lodge artefact add`; read by B2.

#### R2 · Step runs

- Files: step 4's launch path (`ts/src/api/agent-launch.ts`, `ts/src/app/dispatch.ts`, `ts/src/app/dispatch-launch.ts`, `ts/src/app/dispatch-runs.ts`), step 4's start items (`ts/src/app/start-items.ts`, `ts/src/store/start-item-events.ts`, a migration adding `start_items.step`), the run's start body (`ts/src/app/run-model.ts`, `ts/src/store/run-events.ts`), and `ts/src/app/step-runs.ts` (`stepOf`, `runPlace`).
- `session-launch` gains an optional `step` (`{ task, agent, subject, seen, step? }`); a launch with a `step` is a step run, and its `step` must be the task's current one or the one `then` names.
- A step run's role is the step's `acts` (an agent role, else the launch is refused); `runs_on` narrows the launch: `cloud` takes only the `cloud` agent kind, `runner:<machine>` only that machine, `any-runner` any, and `server` is refused as "a step that runs on the server is not built".
- A launch with a `step` on an unadopted project is refused with "this project follows no workflow".
- `Dispatch.launch` calls `StartGate.beforeStart` once step 4's `startRules` allowed it and refuses with its reasons, then `StartGate.started` once the run is placed (wired to `ALLOW_ALL` until B2); a launch with no `step` keeps step 4's path unchanged.
- The run records role, step, entry, and the tip of the task's branch in its `run-started` body; `RunOf.role` (`ts/src/app/dispatch-runs.ts:78`) answers that role, so a step run's own launches ask as that role; the token goes to the session through its runner, as for every launched run (call 26).
- A start that waits (no runner, or held) is step 4's start item with the `step` kept, and `acceptStart` launches it as a step run.
- Step 2's `session start` and a plain launch stay plain: role and step `null`, events stamped with the task's step and entry at registration for usage only, moving nothing.
- The tip is read through `ApiOptions.facts` (`GitFacts.tip`), which B1 fills; before that it is `null`, which B3 reads as no tip (call 11).
- Every `run-reported` and usage event body gains `step` and `entry` from the run's start (build review M-1); a to-do item report gains optional `commit` and `into`, and no branch, since the branch is lodge's (call 29; s-1hecad's "or branch" is the task's branch).
- `runPlace(w, project, run)` answers `{ role, step, entry, tip }`, read by B2 and B3.
- First failing test: `tests/app/step-runs.test.ts` `a_run_launched_for_review_has_the_reviewer_role`, then `a_plain_launch_has_no_role`, `a_step_launch_on_cloud_refuses_a_runner_kind`, `a_held_step_start_keeps_its_step`, `usage_reported_after_a_move_keeps_the_runs_step`, and `a_refused_start_writes_nothing`.
- Reached by: `session-launch` with `step` (C1's `start` item and the page's start answer it), `lodge session start`, and the hook's usage report.

#### H1 · Step 2's task seams and the reserved role

- Files: `ts/src/store/tasks.ts` (the hook call), `ts/src/app/tasks.ts` and `ts/src/api/tasks.ts` (refusals and the person operation `task-branch`), `ts/src/api/tokens.ts` (the reserved role).
- `SqliteTasks` takes an optional `after: AfterTaskChange` and calls it inside `change`'s transaction.
- On an adopted project, `task step`, `task done`, and `task reopen` are refused with "this project follows a workflow: use lodge task back or a go"; the adoption test is a `Workflows` port passed to `ProjectTasks`.
- `task-branch` renames a task's branch as the person; a name `git check-ref-format --branch` would refuse is refused.
- `token-issue` refuses the role `lodge` with "lodge is a reserved role" (`ts/src/api/tokens.ts:31`).
- First failing test: `tests/app/tasks.test.ts` `a_step_change_on_an_adopted_project_is_refused_naming_task_back`, then `tests/api/person.test.ts` `token_issue_refuses_the_role_lodge`.
- Reached by: the person operation `task-branch`, `token-issue`, and S1's hook once B1 wires it.

### Wave 2

#### B1 · Workflow operations and settings

- Files: `ts/src/app/workflows.ts`, `ts/src/api/workflow-ops.ts`, `ts/src/cli/workflow-verbs.ts` (`WORKFLOW`), `ts/src/cli/workflow.ts`; the handlers `workflow-change`, `start-rules-change`, `repository-change`, and `settings-change`; `ApiOptions.workflow` and `ApiOptions.facts` (G1's `gitFacts`) filled in `ts/src/main.ts` (build review B-3), with S1's stores, `placeOnCreate`, and `ACT_HANDLERS`.
- Commands: `lodge workflow show [plan|task]`, `history`, `set <file> --by P --words W`, `adopt [<file>] [--map old=new]... --by P --words W`, `settings [--repository PATH] [--remote R] [--base B] [--silent-after MIN] --by P --words W`, and `may-start <task> <role> [--as ROLE] [--depth N]` (A2's `startRuleProblems`).
- `workflow set` on an unadopted project is refused with "adopt a workflow first: lodge workflow adopt", so no project is half-adopted.
- An agent's `set`, `adopt`, and `settings` go through `relay`; the person's own operations in `api/person.ts` are reachable through the API with her passkey, and in practice she reaches them by approving a relay, since neither the page nor the command carries her (spec review B-1).
- Reversing `repository-change` is one `Settings.set` with `withdrawFrom` the version it reverses (section 4); the `settings-change` handler's `check` refuses a payload naming repository, remote, or base, so a held `repository-change` cannot be bypassed through it.
- Adoption and a workflow change's map assign `lodge/<plan id>` to every plan they place that has no branch (call 29).
- First failing test: `tests/e2e/workflow.test.ts` `an_agents_workflow_set_waits_and_applies_on_approve`, then `reversing_a_repository_change_turns_its_checks_unknown`, `a_settings_change_naming_the_repository_is_refused`, and `adoption_assigns_each_plan_a_branch`.
- Reached by: `lodge workflow`, the page's held list, and D1.

#### B2 · Moves

- Files: `ts/src/app/moves.ts` (`go`, `back`, `settleTask`, `settleParent`), `ts/src/app/move-actors.ts`, `ts/src/app/start-gate.ts` (the real `StartGate`: `startRuleProblems` with the project's start rules, then `nextStartProblems`; wired in `ts/src/main.ts`), `ts/src/api/move-ops.ts`, `ts/src/cli/task-verbs-moves.ts`; handlers `go`, `send-back`, `reopen`; verbs `lodge task go <id> --by P --words W` and `lodge task back <id> [<step>] --reason R --by P --words W`; the settle calls after C's upload and after a child's move to `done` (call 17), with the actor `LODGE`; the send-back and reopen reason on the move (call 22).
- Each handler's `apply` is one `Positions.move` and its `reverse` one `Positions.restore`; `reversible` answers a reason once the task has a later move, run start, or upload, or a move rests on the act's move (section 4); a reopen's `apply` carries `relayed`, which W0's `taskRefusal` accepts.
- `settleParent` records `rests` and reads each child's basis through `effectiveBasis`; reviews qualify by joining R2's `runPlace` (call 26).
- The actor table (build review I-12):

| Move | A person in `acts` or an owner | A project token | A session token | Lodge |
|---|---|---|---|---|
| go | `go` operation | `relay` act `go` | `relay` act `go`, own task only (`ownTask`) | never |
| send back | `back` operation | `relay` act `send-back` | the same, own task only | on findings |
| reopen | `back` from `done` | `relay` act `reopen` | the same, own task only | never |
| findings, children done | never | never | never | `settleTask`, `settleParent` |
| `next` | `session-launch` with `step` for the `then` step (R2) | never: it registers a plain session only, which moves nothing | a step run whose role the start rules let start the `then` step's role | through `StartGate.started`, in `Dispatch.launch` |

- First failing test: `tests/app/moves.test.ts` `a_child_reaching_done_settles_its_parent`, then `an_agent_go_without_by_is_refused`, `a_childs_start_is_refused_while_its_parent_is_not_at_its_children_done_step`, `a_go_after_the_next_run_started_is_no_longer_reversible`, `reversing_a_childs_go_after_its_parent_settled_is_refused`, and `a_reversed_send_back_restores_the_fix_round_count`.
- Reached by: `lodge task go` and `back`, the page's `go` item (C1), C's upload, and `StartGate`.

#### B4 · Usage and flags

- Files: `ts/src/app/usage-totals.ts`, `ts/src/app/task-flags.ts`, `ts/src/api/usage-ops.ts`, `ts/src/cli/task-verbs-usage.ts`; verbs `lodge task usage <id>` and `lodge task flags [<id>]`.
- First failing test: `tests/app/usage-totals.test.ts` `a_runs_usage_splits_across_two_steps_by_stamp`.
- Reached by: `lodge task usage`, `lodge task flags`, C1, and C2.

#### Q1 · Drafts to the agent's own decision and to flagged messages

- Files: `ts/src/app/writes.ts` (lines 138-160), `ts/src/app/awaits.ts`, `ts/src/core/threads.ts` (the optional `for` key), `ts/src/app/threads.ts` (`writeMessage`, imported at `ts/src/app/held.ts:6`), `ts/src/app/work-threads.ts`, the store's record-thread and work-thread writes (each taking a `stamp`), and the `message` handler.
- An agent's add with a decision `decided_by` a person other than the agent is refused with "record it under your own role with her quote; she confirms it with lodge confirm" (call 31); the decision so recorded waits in her list as "decision to confirm", and `confirm` makes it read as hers.
- A message `--by` a person from an agent goes through `relay` as act `message`, `at-once` by default: written `by` the agent with `for: <person>`, a flagged row; Confirm writes her own message in the same thread, "I confirm message N, written for me by <role>.", as the `act-approved` write; Reverse writes a withdrawal message `by` her as the `act-reversed` write (section 4).
- Entries whose wording must change before Q1 builds, drafted by the coordinator for the author's session (this plan writes none): s-yenn11, d-2v8vtk, d-znagqe, d-zzfmj2 (SRV-2), d-4qv0xb (carried tests assert the held line), s-paf12c, and s-pyr5rx (a relayed go, send-back, and reopen stand at once as the agent's); d-jtxwg3 if its held line names decisions.
- Old `held` events replay and settle as today (section 8).
- First failing test: `tests/app/writes.test.ts` `an_agent_decision_with_her_quote_passes_the_checks` (it settles call 31's "verify"), then `an_agents_add_decided_by_a_person_is_refused_naming_confirm`, `an_agents_message_in_her_name_is_the_agents_until_confirmed` (it also reads the thread file after Confirm and finds her message), `a_reversed_message_is_withdrawn_by_her`, and `a_held_draft_stored_before_q1_still_waits`.
- Reached by: `lodge add`, `lodge ask` and `reply` with `--by`, and the page's held list.

### Wave 3

#### B3 · Claims

- Files: `ts/src/app/claims.ts` (`checkTask(project, task)`), `ts/src/api/claim-ops.ts`, `ts/src/cli/task-verbs-check.ts`, reading `ApiOptions.facts` (B1 fills it); verb `lodge task check <id>`.
- Checks every item with a `check` at the task's current step and entry against the task's branch (or its plan's), the base, and the tip R2 recorded for the run that named the commit (`runPlace`, call 11), records the settings version each check ran under, and settles after (call 17).
- An item's `into` left out is the project's base setting.
- First failing test: `tests/app/claims.test.ts` `committed_is_unknown_when_no_repository_is_set`, then `a_commit_on_the_task_branch_is_confirmed` and `a_siblings_earlier_commit_does_not_confirm_committed`.
- Reached by: `lodge task check`, and C2's view of the outcomes.

#### C1 · Waiting items and the page

- Files: `ts/src/app/waiting-steps.ts` (`withSteps`, a `WaitingSource` composed as step 4's `withStarts` is, `ts/src/app/waiting-starts.ts:46`), `ts/src/app/waiting-across.ts` (kinds `go` and `flag` if F-3 is yes in `WaitingKind`, each a `WaitingItem` with `answers`; build review I-14), `ts/src/app/waiting-starts.ts` (a step start item names its step), `ts/src/api/page.js` (Go and Send back buttons on a `go` item, the reason form shared with Decline; 229 lines, so its additions go in a file of their own as `page-sessions.js` does).
- `withSteps` reads positions and workflows from `ApiOptions.workflow`, passed where the `waiting-across` operation composes `withStarts` (`ts/src/api/person.ts`).
- A start is step 4's start item, R2 having added its step; C1 shows a step start item to call 20's person, answered by step 4's `start-accept`, and a child's start item is refused while call 27's gate refuses it; a `go` item goes to call 20's person and its basis reads through `effectiveBasis`.
- First failing test: `tests/app/waiting-across.test.ts` `a_task_at_a_go_step_waits_for_the_owner_when_unassigned`, then `a_childs_start_item_waits_until_its_parent_reaches_children_done`.
- Reached by: `waiting-across` and the page.

#### C2 · The brief and `task show`

- Files: `ts/src/app/brief.ts` (`taskBrief`, line 75) and `ts/src/app/brief-text.ts` (`briefText`, line 74), and `ts/src/cli/task-show-steps.ts`, called once from `task show` in `ts/src/cli/tasks.ts`.
- Sections: step and entry, takes and gives with their versions, checklist with reported and checked side by side, the last five moves with basis (through `effectiveBasis`), actor (relayed acts as "the agent, for P", unconfirmed), and reason, a reversal shown as "reversed move N", and flags.
- First failing test: `tests/app/brief.test.ts` `a_reported_commit_and_its_unknown_check_show_side_by_side`.
- Reached by: `lodge task show` and the brief.

### Wave 4

#### D1 · End to end, the guide, and rebuild

- Files: `ts/tests/e2e/workflow-flow.test.ts`, `ts/src/cli/guide.md`.
- One plan through mock, plan, two reviews with a send-back, build with two children in order, review, and a merge go, on the fake clock of `ts/tests/e2e/server.ts`, with a silent run and a third fix round flagged; the repository is set through a relayed `repository-change`, and one relayed go is confirmed and one reversed; a review uploaded with the project token naming the reviewer run moves nothing.
- A rebuild comparison on a store holding old-form and new-form events (section 8).
- The guide gains the workflow commands, `--by` and `--words`, and what held and flagged mean.
- Reached by: `bun test tests/e2e/workflow-flow.test.ts`, inside the gate.

## 11. After the waves

- The coordinator's final merge runs `sh scripts/check-ts.sh` on the merged tree, and no `/** @public */` tag this plan added remains.
- The spec entries Q1 names are changed by the author's session before Q1 builds; if they are not changed, Q1 waits and the rest merges.
- Builds and fix rounds go to Codex (d-bc5jk7); each brief names its slice's first failing test and checks.
- The calls of section 5 are recorded as decisions after the waves, each by whose it is, with the author's own recorded once (AU-1), at the time she gave it.

Model: Opus 5.5 (claude-opus-5-5), one agent, no subagents.

## 12. Review findings and where this plan answers them

Spec review is `2026-11-28-lodge-server-workflows/plan-review-spec.md`; build review is `2026-11-28-lodge-server-workflows/plan-review-build.md`.
Minors taken in a sentence: spec M-1 (`runs_on` default, section 3), M-2 (call 29; building on the plan's branch waits for step 6), M-3 (call 20), M-4 (C1's test names an unassigned task at a `go` step), M-5 (cross-references rewritten), M-6 (skipped, section 3), M-7 (call 12), M-8 (F-2), M-9 (d-bc5jk7 and one recording time, section 11), M-10 (F-2 needs no spec edit), M-11 (`Held` found by `seq`, P1), M-12 (no `Projects` method, W0 item 7), M-13 (call 22), M-14 (F-3); build M-1 (R2 stamps in the body), M-2 (section 7), M-3 (`WorkflowProblem`, W0), M-4 (one artefact list, W0 item 3), M-5 (call 17), M-6 (call 22, `writeMessage`), M-7 (`gitFactsWith`, G1), M-8 (`into` defaults to the base setting, call 30), M-9 (D1), M-10 (B1 refuses `workflow set` on an unadopted project, naming `adopt`).
Every Minor of both reviews is taken.

| Finding | What it said (short) | Where answered |
|---|---|---|
| spec B-1 | set, adopt, and repository unreachable | section 4 (`relay`), B1 commands and person fields |
| spec B-2 | an unfetched clone answers `refuted` | coordinator's ruling 2, call 28, G1 |
| spec I-1 | stale assumptions about step 2 | section 2 |
| spec I-2 | step copied in `apply`; usage credited to the start step | R2 stamps, call 14, A2 `usageTotals` |
| spec I-3 | `next` redefined | section 3 "Meanings", call 27 |
| spec I-4 | the workflow a free graph | section 3 "Edges", call 3, A1 refusals |
| spec I-5 | `sendBack` refuses every target | call 21, A2 `sendBack` |
| spec I-6 | newest review only, settling on the first | coordinator's ruling 4, call 26, `reviews` |
| spec I-7 | no findings on upload | R1 |
| spec I-8 | a child at done never settles its parent | call 17, B2 `settleParent` |
| spec I-9 | children worked before the parent reaches build | call 27, B2 start gate |
| spec I-10 | a session passing its own review | call 26 |
| spec I-11 | any commit confirms `committed` | call 11, G1 `commitOn` |
| spec I-12 | an owner's go overriding `children_done` and checked items | call 10, A2 `goMove` |
| spec I-13 | children's basis labelled `checked` | call 10 |
| spec I-14 | task moves bump `heads.rev` | coordinator's ruling 3, section 7 |
| build B-1 | `task-*` kinds swallowed by A's apply | section 2 head seam (exact kinds), coordinator's ruling 3 |
| build B-2 | `TaskKind` exported twice | W0 item 5 |
| build B-3 | `Projects.workflowsFor` | W0 item 7, B1 |
| build B-4 | no findings slice | R1 |
| build B-5 | no reachable caller | "Reached by" on every slice, section 10 |
| build I-1 | `heads.rev` | coordinator's ruling 3 |
| build I-2 | stale assumptions about step 2 | section 2 |
| build I-3 | usage per Claude session | call 14, `UsageDelta` |
| build I-4 | `Usage` not importable into `core` | W0 item 2 |
| build I-5 | two sources for state | call 9, H1 |
| build I-6 | transactions | W0 item 4, S1 `move`, H1 hook |
| build I-7 | `StepPosition` lacks entry counts | call 18, `StepPosition.entries` |
| build I-8 | positions keyed by task only | section 8 |
| build I-9 | merge conflicts in shared files | section 7 |
| build I-10 | same-wave dependencies | section 10 waves, W0 item 7 |
| build I-11 | a relay cannot reach a person-only operation; two approve paths | section 4, P1 |
| build I-12 | no actor table | B2 |
| build I-13 | git exit codes and `pushed` | G1 |
| build I-14 | `StepWait` is not a `WaitingItem` | C1 |
| build I-15 | knip exits | section 7 |
| build I-16 | a web package and screenshot tooling | coordinator's ruling 7, P1, C1 |

### Round 2: the recheck

The recheck is `2026-11-28-lodge-server-workflows/plan-recheck.md`, read against `server-tasks` at `96c58f8`.

| Finding | What it said (short) | Where answered |
|---|---|---|
| B-1 | a flagged decision in her name has no record form that is the agent's; a second confirm path | section 4 "Nothing an agent does is recorded as hers", call 31, Q1 (the agent's own decision with `quote`, the existing `confirm`, an agent's add `decided_by` a person refused) |
| I-1 | relayed acts move `heads.rev` | coordinator's ruling 3, section 4 (five `act-*` kinds in `WORK_ITEM_EVENTS`), P1 test `a_relayed_go_and_its_confirm_leave_the_head_alone` |
| I-2 | "reversible" undefined per act | section 4 table "Kinds of act, and what Reverse does", B2 (`reversible` answers a reason), B1 and S1 (`withdrawFrom`) |
| I-3 | an unconfirmed relayed go stored as a person's go | calls 10 and 13 (`StepMove.relayed`, basis `reported` until confirmed), C2, F-4 |
| I-4 | a relayed reopen refused by step 2's store | W0 item 1 (`taskRefusal` accepts a reopen carrying a relayed act, `ts/src/core/tasks.ts:114-118`), F-6 (at once and flagged) |
| I-5 | a session token relays acts on any task | section 4 `relay` refusals, B2 actor table, P1 test `a_session_token_relays_nothing_on_another_task` |
| I-6 | the fixed hold rules writable by a settings change | section 4, `FIXED_HOLD`, `Settings.setActs` apart from `set`, S1 refusal, `ruleFor` (W0), P1 test `a_stored_at_once_for_workflow_change_still_holds` |
| I-7 | `Placement` already a `#core` name | renamed `StepPosition` (`ts/src/core/order.ts:6`) |
| I-8 | a flagged act can half-exist | section 4 (the transaction rule, `ActStamp`), S1, P1 test `a_second_apply_of_one_relayed_act_writes_nothing` |
| I-9 | her list draws a held act as a blank add | P1 (`ts/src/app/waiting-across.ts` act branch, `present-held.ts` content per act) |
| spec I-4, M-2 | the edge rule vacuous | section 3 "Validation" edge rule, A1 refusals |
| spec I-9, M-6 | `build` named, C1's `start` ungated | call 27 (the parent's `children_done` step), B2 and C1 tests |
| spec I-10 | where a run's role comes from | call 26, R2 (`session-launch` with `step`, role from the step's `acts`), section 9 |
| spec I-11 | a sibling's or any branch's commit confirms `committed` | calls 11 and 29, R2 tip stamp, G1 `commitOn(..., startTip)`, B3 test, H1 (no agent names a branch) |
| spec I-14, build I-1 | as I-1 | as I-1 |
| build I-9, M-5 | shared-file blocks, `ts/src/main.ts` unlisted | section 7 (one `task-verbs-<slice>.ts` per slice, `main.ts` row), C2 `task-show-steps.ts` |
| build I-11 | `waiting-across.ts` not in P1 | P1 Files |
| build I-12 | own task against another task; the run's role | B2 actor table, R2 |
| build I-14, M-12 | `waitingOf` has no workflows | C1 (`WorkflowStores` beside `Wiring`) |
| build I-16, M-4 | the tour screenshot line | removed from C1 |

Minors taken in a sentence: M-1 (A1's "Reached by"), M-3 (defaults: `plan-fix` gives `[plan]`, `fix` gives `[report]`), M-7 (state set by the act events' apply, never in `act-held`), M-8 (section 8, unstamped only), M-9 (Q1 adds s-pyr5rx), M-10 ("Reached by" on every slice), and M-11 (`reported` below `checked` below `go`).
Every Minor of the recheck is taken.

Taken otherwise than written, with the reason:

- Spec I-10's smallest change, the token's role, is not taken: the coordinator ruled that the role comes from the step that started the run (call 26), which also stops a `reviewer` token starting a build.
- I-4 is answered by letting `taskRefusal` accept a reopen carrying a relayed act (W0 item 1), the reopen standing at once and flagged as the agent's (F-6).
- I-6 is answered by a separate `setActs` with a store refusal, not only by dropping `acts` from `settings`, so the person's own `rules-set` cannot write `at-once` for `FIXED_HOLD` either.
- Spec I-11's smallest change, the stamped tip, is taken together with a branch only lodge assigns (call 29), since the stamp alone leaves an agent free to point its task at another branch.

### Round 3: the second recheck

The second recheck is `2026-11-28-lodge-server-workflows/plan-recheck2.md`, read against `server-tasks` at `96c58f8`, with the coordinator's account of slice B as built.

| Finding | What it said (short) | Where answered |
|---|---|---|
| I-1 | a confirmed message never reads as hers where it is recorded | section 4 "Messages" (Confirm writes her own message in the thread), coordinator's ruling 15, Q1 and its test reading the thread file |
| I-2 | a child's go offered as reversible after its parent moved on it | section 4's reversal rule and table (`rests`, Reverse not offered), A2 (`rests`), B2 test `reversing_a_childs_go_after_its_parent_settled_is_refused` |
| I-3 | a reversal's entry unsaid | section 4's reversal rule (`reverses`, the stored position restored, not an entry), calls 18 and 10, S1 `restore` and test, B2 test `a_reversed_send_back_restores_the_fix_round_count` |
| I-4 | the one-transaction rule breaks Reverse, second writes, and approval | section 4 "The transaction rule" and its table, `ActStamp` and `stampAct` (W0), one port write per handler moment (W0 ports), call 22 (reason on the move), `Settings.set`'s `withdrawFrom` |
| I-5 | the fixed hold rules guarded on write only | section 4 "The rule", `DEFAULT_ACT_RULES` and `ruleFor` (W0 item 6 and its test), `act-rules-set` apart from `process-set`, P1 test `a_stored_at_once_for_workflow_change_still_holds` |
| I-6 | a session can still pass its own review | coordinator's ruling 16, call 26, R1 (uploader `null` for a project token), R2 (a launch with `step`, plain sessions roleless), section 9, F-7, D1 |
| I-7 | `agent("lodge")` is any token with role `lodge` | `LODGE` actor (W0 item 7), H1 (`token-issue` refuses `lodge`), A1 (refused as a start role), coordinator's ruling 17 |
| W-1 | five same-wave links in wave 1 | W0 items 1, 2, 6, 7, and 8; R1 stores the run only and B2 joins `runPlace`; R2 reads the tip through `ApiOptions.facts` |
| r1 B-1 (message) | partly: Confirm writes nothing in the thread | as I-1 |
| r1 I-2 | partly | as I-2 and I-3 |
| r1 I-6 | partly: read side | as I-5 |
| r1 I-8 | partly | as I-4 |
| spec I-10 | partly: the starter holds the run's token | as I-6 |
| spec I-11 | partly: `agent("lodge")`; adoption gets no branch | as I-7; call 29 and B1 (adoption assigns `lodge/<plan id>`) |
| build I-12 | partly: the `next` row | B2 actor table (`session-launch` with `step`; a project token registers a plain session only) |

Minors taken in a sentence: M-1 (reopen at once and flagged, W0 item 1, F-6), M-2 (F-5's cost), M-3 (`effectiveBasis` in A2, the parent's basis fixed at settling), M-4 (the withdrawal written `by` her), M-5 (`message` scoped in `relay`), M-6 (`held()` answers `flagged` rows; `settleHold`'s guard serves record adds only), M-7 (a defaulted `then` names its step), M-8 (adoption assigns branches), M-9 (section 7's `person.ts` and pinned-group rows), and M-10 (Q1's Files).
Every Minor of the second recheck is taken, and its Also seen items are taken where they cost a line: a failed at-once apply is declined (section 4), a repository reversal reaches later versions and is not closed by a silent-time change (section 4, S1), `settings-change` refuses repository fields (B1), and R2's tip is `null` before B1 fills `facts`.

Taken otherwise than written, with the reason:

- I-5's smallest change reads an absent kind as `hold`; the coordinator ruled that it reads as its declared default, and `ruleFor` answers `hold` for `FIXED_HOLD` whatever is stored, so absent never means at once for the three kinds that widen rights.
- I-6's question F-7 is asked in a narrower form: by the coordinator's ruling a review uploaded with a project token qualifies for nothing, so the remaining paths are a reviewer token handed to the wrong session and a relayed go at a review step.
- I-7 takes both of its options, the reserved role and an actor kind of its own, since a token issued with role `lodge` before H1 still exists.
- W-1 keeps R1 in wave 1 rather than moving it: R1 stores only the uploader's run, and B2, in wave 2, joins its role, step, and entry.
- Call 22 changes: a reason is stored on the move, not as a thread message, so a send-back is one write (I-4); its cost is in call 22.

## Also seen

- Between R2's merge and B2's the start rules bind nothing, since `ALLOW_ALL` is the gate (call 25).
- Her person operations `workflow-set`, `workflow-adopt`, `settings-set`, `rules-set`, and `task-branch` have no form on the page and the command cannot carry her, so until step 3 she reaches them only through the API or by approving a relay.
- Sizes: `ts/src/api/page.js` is 229 lines and `ts/src/app/waiting-across.ts` 245 before P1 and C1 add to them, so P1 moves `heldItem` out first and C1 adds in files of their own (section 7).
- Under F-1 (local clone, no fetch), a cloud session's commits are absent from the server's clone, so `committed` and `pushed` answer `unknown` in the normal flow; F-1's cost says so.
- A planner session relaying a go at `merge` moves its own plan to `done` in step 5 before she confirms; F-4 covers the merge, and the move's basis stays `reported` until she does.
- A workflow change's map that sends a child to `done` settles its parent through call 17, as a move does.
- The entry view drops the quote of a decision not by a person (`ts/src/core/views.ts:66`), so an agent's decision carrying her quote shows no quote at level 1 until she confirms it.
- A person's own send-back of a child from `done` after its parent settled past `children_done` leaves the parent ahead of an open child; step 5 does not move the parent back, as for any person's move.
- With no page form for a launch with `step` until step 3, she starts step runs through the API (`session-launch` with `step`) or by accepting a step start item; the command has no launch verb in step 4 either.
