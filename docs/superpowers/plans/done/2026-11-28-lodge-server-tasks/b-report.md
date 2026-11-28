# Slice B, sessions that report: report

Model: Claude Opus 5.5 (claude-opus-5-5), one agent, no subagents, every step.
Worktree `server-tasks-b`, branch `server-tasks-b`, base 96c58f8.
Commits: 95f2ca1 (app, store, api), 8ac1d62 (cli, e2e), d174aa0 (fix round from `b-review.md`); all pushed to `origin/server-tasks-b`.
Read: CLAUDE.md, the plan (global constraints, calls, changes after review, B), merge1 report, s-jqh7hf, s-8v6ek2, s-a2y9t3.

## Built, by layer (paths under `ts/`)

- app
  - `src/app/ports.ts`: `SessionRef`; the agent actor carries `session`.
  - `src/app/accounts.ts`: `AgentToken.session`.
  - `src/app/run-model.ts` (new): the run types, the limits (`runRefusal`), `heartbeatDue`, `changedRun`.
  - `src/app/session-rules.ts` (new): `ownTask`, `mayStart`.
  - `src/app/work-threads.ts`: `sessionMayWriteAbout`, called once from `threads.writeMessage` for ask, reply, and close.
  - `src/app/runs.ts` (new): the `Runs` port and `ProjectRuns`.
  - `src/app/tasks.ts`: the `Tasks` port has `creator(project, id)`; `ProjectTasks.record` is async and refuses a session's write outside its task and the children it created under it.
  - `src/app/writes.ts`: `mintUnused` takes prefix `"r"`.
  - `src/app/index.ts`: front door exports.
- hook: `src/hook/usage.ts`, `report.ts`, `index.ts` import `TokenCounts` and `Usage` from `#app`; the hook front door exports only `totalUsage`.
- store
  - `src/store/schema.ts`: migration 6, table `runs(project, id, task, created, body)` and column `tasks.session`, the session that created the task.
  - `src/store/run-events.ts` (new): `run-started`, `run-reported`, `run-ended`, applied to `runs`.
  - `src/store/runs.ts` (new): `SqliteRuns`. Start and token issue are one transaction, and so are end and token revoke. A heartbeat less than a minute after the last is answered and not recorded.
  - `src/store/accounts.ts`: `issueTokenIn`, `revokeTokenIn`, and `tokenLiveIn` exported for use inside a transaction. Revoking a token also revokes the live session tokens it minted, in the same write. A token issued before this change reads `session: null` and `mintedBy: null`.
  - `src/store/runs.ts`: a start whose minting token is no longer live is refused and records nothing.
  - `src/store/events.ts`: the run kinds are in `WORK_ITEM_EVENTS`, so they never move `heads.rev`; `rebuild` clears `runs`.
  - `src/store/tasks.ts`, `task-events.ts`: an event made by a session names the session in its body; the projection keeps it out of the task and writes the creating session to `tasks.session`; `SqliteTasks.creator` reads it.
  - `src/store/sqlite-store.ts`: `workItem` answers `r-` IDs, and a task's parent and creator.
- api
  - `src/api/sessions.ts` (new): operations `session-start`, `-steps`, `-status`, `-heartbeat`, `-usage`, `-end`, `-show`, `-list`.
  - `src/api/auth.ts`: a token's session reaches the actor; `projectTokenOf(actor)` answers the project token an agent actor authenticated with (a `WeakMap` keyed by the actor), and `session-start` records it as the session token's `mintedBy`.
  - `src/api/tokens.ts`: `newSecret` exported.
  - `src/api/options.ts`, `operations.ts`: `runs` option and dispatch.
  - `src/main.ts`: wires `SqliteRuns`.
- cli
  - `src/cli/grammar-sessions.ts` (new): `SessionCommand`, `SESSIONS`.
  - `src/cli/sessions.ts` (new): `runSession`; every report the session made is labelled "reported".
  - `src/cli/grammar-data.ts`: `GROUPS.session` and a hand-written `TOP_HELP` line.
  - `src/cli/grammar.ts`, `commands.ts`: the command union and the dispatch.
- tests
  - New: `tests/app/runs.test.ts`, `tests/app/run-fakes.ts`, `tests/store/runs.test.ts`, `tests/api/sessions.test.ts`, `tests/api/session-scope.test.ts` (thread scope, concurrent heartbeats, rebuild over a full lifecycle), `tests/cli/grammar-sessions.test.ts`, `tests/cli/session-output.test.ts`, `tests/e2e/sessions.test.ts`.
  - Changed: `tests/store/tasks.test.ts`, `accounts.test.ts`, `database.test.ts` (version pin 5 to 6, left for the merge), `task-seams.test.ts`, `work-thread-flows.test.ts`, `tests/api/write.test.ts`, `tests/app/front-door.test.ts`, `fakes.ts`, `task-fakes.ts`, `tests/hook/usage.test.ts`, `tests/cli/grammar.test.ts`, `tests/e2e/help-lists-every-command.test.ts`.
  - e2e helpers: `tests/e2e/server.ts` has `startSession`, and `tests/e2e/project.ts` has `startSession` and `runWith(env, ...argv)`.

## Signatures other slices call (all from `#app`)

```ts
interface SessionRef { readonly id: string; readonly task: string }
type Actor = { kind: "person"; name: string } | { kind: "agent"; role: string | null; session: SessionRef | null };
function agent(role: string | null = null, session: SessionRef | null = null): Actor;
// person or project token: true; session: task.id is the session's task, or task.parent is and creator is the session
function ownTask(actor: Actor, task: Pick<Task, "id" | "parent">, creator: string | null): boolean;
function mayStart(actor: Actor, task: Task, agent: string): boolean;         // person or project token; not a session token
interface AgentToken { ...; readonly session: SessionRef | null; readonly mintedBy: string | null }
interface Tasks { ...; creator(project: string, id: string): Promise<string | null> } // the session that created the task
interface WorkItem { readonly id: string; readonly title: string; readonly parent: string | null; readonly creator: string | null }
// Store.workItem(id): Promise<WorkItem | null>
function sessionMayWriteAbout(store: Store, actor: Actor, about: string): Promise<void>; // in work-threads.ts, not exported from #app

interface TokenCounts { readonly input: number; readonly output: number; readonly cacheRead: number; readonly cacheWrite: number }
type Usage = Readonly<Record<string, TokenCounts>>;                          // moved from hook/usage.ts

interface Runs {                                                             // the session port
  runs(project: string): Promise<readonly Run[]>;
  start(project: string, actor: Actor, start: RunStart, credential: { token: AgentToken; hash: string }): Promise<Run>;
  change(project: string, actor: Actor, change: RunChange): Promise<Run>;
}
class ProjectRuns {
  constructor(port: Runs, tasks: Tasks, ids: IdSource, clock: Clock, project: string, actor: Actor);
  start(task: string, agent: string, mint: (session: string, task: string) => SessionCredential): Promise<{ session: Run; token: string }>;
  steps(id, steps: readonly RunStep[]); status(id, status: string); heartbeat(id); usage(id, claudeSession: string | null, usage: Usage | "unknown"); end(id);
  show(id): Promise<Run>; list(task: string | null): Promise<readonly Run[]>;
}
```

`Run` holds `id`, `task`, `agent`, `token`, `started`, `by`, `status`, `steps`, `heartbeat`, `heartbeatMs`, `usage`, and `ended`.
`RunStart` is `{ change: "started", id, task, agent, token }`.
`RunChange` is a steps, status, heartbeat, usage, or ended change, each carrying the session's `id`.
`SqliteRuns(database, clock)` comes from `#store`.

## Calls made, with their cost if wrong

1. Who may start a session (coordinator's ruling): a person or a project token; a session token is refused with "a session token may not start a session".
   - A session token minted by a project token records it as `mintedBy`; revoking the project token revokes those session tokens in the same write, and a start whose minter is revoked records nothing.
   - The run of a session whose token was revoked this way is not ended; it stays live until someone ends it. Cost if wrong: `revokeTokenIn` also records `run-ended` for each.
   - `projectTokenOf` is a `WeakMap` keyed by the actor object, so the actor keeps the fixed shape `agent(role, session)`. Cost if wrong: a copied actor loses its minter, and the session token then reads as minted by a person (`mintedBy: null`), surviving the revocation; nothing copies the actor today.
2. `ownTask` admits a child of the session's task only if this session created it.
   - The creating session is in the `task-created` event body and is kept in `tasks.session`, a column added by migration 6; the core `Task` type is unchanged.
   - `ownTask` now takes a third argument, `creator`; slice C's call on an artefact's task passes the creator from `Tasks.creator`.
   - Cost if wrong: drop the third argument and the column.
3. Which events name the session.
   - Call: only task events and run events made by a session carry its ID; record events and work-thread events do not.
   - Cost if wrong: add `eventBody` to the other writers.
4. Who reports on a session.
   - Call: any actor of the project may report on a live session, except that a session token reports only on its own session.
   - Cost if wrong: one check in `ProjectRuns.report`.
5. Done tasks: a session cannot start on a done task; the start is refused as a conflict.
   - Cost if wrong: remove one check in app and one in store.
6. The session token has role null and the label `session r-… on k-…`.
   - Cost if wrong: a label change shows only on the token page.
7. Usage is kept per Claude Code session, and a later report replaces the earlier one for that session.
   - Cost if wrong: if totals across reports were wanted, `changedRun` changes and its tests follow.
8. Limits on what a session reports:
   - agent and status: one line of at most 80 characters;
   - steps: at most 200, each text at most 300 characters and each state at most 40;
   - usage: at most 50 models, names and the Claude Code session ID at most 100 characters, counts safe integers of at least 0.
   - Cost if wrong: change the constants in `run-model.ts`.
9. Operations beyond the plan's verb list.
   - Call: added `session-show` and `session-list`, with CLI verbs `show` and `list`, so that reports can be read back.
   - Cost if wrong: delete two operations and two verbs.
10. Token revocation on end.
    - Call: end revokes the token only if it is still live, so a revocation made earlier from the page is kept.
    - Cost if wrong: none to the data.
11. The heartbeat answer.
    - Call: a dropped heartbeat still answers 200 with the run as it was.
    - Cost if wrong: a caller cannot tell a heartbeat that was dropped from one that was recorded.
12. CLI formats.
    - Calls:
      - the steps file holds one step a line: the state, a space, then the text; blank lines are skipped;
      - the usage file is a JSON object;
      - `--unknown` and FILE exclude each other;
      - the session comes from `--session`, then `LODGE_SESSION`; with neither, the CLI exits 2;
      - start prints the token once, on its own line, with a note to set `LODGE_TOKEN` and `LODGE_SESSION`.
    - Cost if wrong: output text and tests only.
13. Thread scope for a session token.
    - Call: ask, reply, and close are refused for a work item other than the session's own task, the children it created, and the session itself, with "session r writes threads only about its task k, the tasks it created under it, and itself".
    - Threads about records (`d-`, `s-`) are not limited.
    - An `a-` subject is refused until slice C makes artefacts work items here.
    - Cost if wrong: record threads would need the same check.

## Lines shared with slice C (resolve as a union at merge)

- `ts/src/app/writes.ts`: the `mintUnused` prefix union.
- `ts/tests/store/database.test.ts`: lines 47, 57, and 207 pin the schema version; slice B sets 6, and the merged tree pins 7.
- `ts/src/cli/grammar-data.ts`: the `GROUPS` type union, plus one `TOP_HELP` line.
- `ts/src/cli/grammar.ts`: the `Command` union and the `Exclude` list.
- `ts/tests/cli/grammar.test.ts:164`: the command names are one string, so a merge must join both additions into that line.
- `ts/tests/e2e/help-lists-every-command.test.ts`: one array line each.
- `ts/tests/app/front-door.test.ts`: the extras, one line each.

## Gate, last result (on d174aa0's tree)

`sh scripts/check-ts.sh`:
- biome, tsc, depcruise (426 modules), and knip are clean.
- bun test: 2417 pass, 2 fail, both under load from parallel builders:
  - `tests/api/challenge-limit.test.ts`: the known 5000 ms timeout; passes alone with `--timeout 60000` (2 pass).
  - `tests/api/passkeys.test.ts` `sign_in_flood_does_not_evict_pending_registration`: 6705 ms against 5000; the file passes alone at the default timeout (25 pass), and this slice touches neither it nor the code it tests.

## Also seen

- Review M3, which events name the session (`src/store/tasks.ts`, `eventBody`).
  - What: only task and run events by a session carry its ID; a record publish or a work-thread event by a session token reads "agent" in the log, like a project token's.
  - What call 11 would need: pass `eventBody(actor, …)` through `SqliteStore`'s record publish and work-thread writers, and strip `session` where their projections apply the body.
  - Not built, by ruling.
- `src/store/accounts.ts`, `revokeTokenIn`: it now reads every token row to find the minted ones; with `tokenFor` already scanning, the cost of both grows with the number of sessions ever run.
- `src/app/threads.ts` is at 276 of 300 lines after the one call line.

- The plan, call 10, against the brief.
  - What: the plan says a session token can be minted from a project token; the brief says `mayStart` answers no for every agent in this step.
  - Why it matters: the author should settle which one holds before the CLI path is documented.
- biome `check` prints 88 infos: `useLiteralKeys` across `src/api/*.ts` and `src/cli/client.ts`, and `useTemplate` at `tests/hook/hand-edits.test.ts:65` and `:96`.
  - What: these are infos, not errors, and were already there; `tsc`'s `noPropertyAccessFromIndexSignature` wants the bracket form.
  - Why it matters: they bury real diagnostics in biome's default 20-line cap. The organizeImports error in this slice was found only with `--max-diagnostics=200`.
- `ts/tests/e2e/project.ts`, the binary run.
  - What: it now passes only the given environment plus PATH, the same as before for the default token.
  - Why it matters: a binary-mode run with `runWith` carries no `LODGE_TOKEN` unless one is given.
