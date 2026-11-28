Counts: Blocker 0, Important 2, Minor 6

# Step 4, slice G review: placements, the launch rule, and the fixed limits

Reviewer: Claude Opus 5.5, one agent, no subagents, every step.
Branch `server-runner-g` at ce06dab against `server-runner` 86227aa; read-only on the slice's worktree.
Probes and mutations ran in a detached scratch worktree of ce06dab (removed at the end), each `bun test` under `timeout` and `systemd-run --user --scope -p MemoryMax=2G`; the full gate was not rerun.

Overall: the launch rule as written answers every case of section 5's attacker list for starts that the plan names, the projection rebuilds, the events move no head, and no path reaches a launch through step 2's `mayStart` alone.
The two Important findings are both places where the code follows the plan's words literally and the words leave a hole; both need the author or the coordinator, not a fix round on G's own judgement.

## Findings

### I-1 · Important · Any member of the project launches an agent on the assignee's machine at once, unflagged, with no item in her list

`ts/src/app/start-rules.ts:70-84`.
The person branch answers `allowed`, `flag: false`, `hold: false` for any person actor, and picks the machine from `context.online(task.assignee)`, never comparing `actor.name` with `task.assignee`.
Projects have several members (`Role.MEMBER`, `ts/src/app/ports.ts:140`; `SqliteProjects.addMember`, `ts/src/store/projects.ts:77`), and a member may create and assign tasks.
Concrete input, run as a probe against ce06dab: task `k-other0` assigned to `ada`, ada's runner `m-laptop` online with `claude-code: default`, actor `person("bo")`.
Answer: `{"kind":"allowed","starter":"person","parent":null,"root":"k-other0","depth":0,"machine":"m-laptop","mode":"default","flag":false,"hold":false}`.
So bo writes a task text (which reaches the brief), assigns it to ada, and launches it: an agent runs on ada's machine, with her sign-ins and her folder's hooks, without her click and without even a `started` item, since "her own starts make no item" and this one is classed as hers.
Section 5's attacker list has no "another member of the project", and call 9's "only acts that widen an agent's own rights are held" was written with one person in mind; s-nj99c5's "a runner runs only its person's tasks" is satisfied by the assignment, which bo controls.
The code follows the plan's words ("the person: any kind, `flag: false`, `hold: false`"), so this is a plan gap, not a builder error.
Fix (one line plus a test, if the author agrees): in the person branch, `hold: actor.name !== task.assignee`, and `flag` the same, so another member's launch on her machine becomes a `start` item with reason `held` in the assignee's list; or refuse it outright with "only the assignee launches sessions on her machines".
Test: `person("bo")` on a task assigned to `ada` is held (or refused); `person("ada")` on the same task acts at once.

### I-2 · Important · The total of 10 is per task for ever, counts the person's own starts, and has no reset

`ts/src/app/start-rules.ts:96-100`, `ts/src/store/placements.ts:132-140`.
`counts(project, own.root)` counts every placement ever made whose `root` is that task, including the person's own depth-0 starts, ended or not, and the person's start always takes `root: task.id` (`start-rules.ts:72`).
So every chain the person ever starts on one task shares one budget of 10 and one budget of 4 live.
Concrete input, run as a probe: nine ended placements with root `k-root00` plus the live session `r-root00` on it; `r-root00` asking for a same-kind start on its own task is refused with "10 sessions were already started under k-root00".
In use: she relaunches a coordinator on a plan task over a week (each launch a placement with that root); from the tenth on, every coordinator she starts there can never start a child, and nothing in lodge ever lowers the count.
A single misbehaving session can likewise spend the task's whole budget in one afternoon and leave the task without delegation for good.
The live budget is shared the same way: four live sessions of hers on one task leave none of them able to start anything.
The plan says "at most 4 live and 10 launched in total per root task", and also defines root as "the task of the person's start at the top of the chain", which reads as per chain; the code takes the first reading.
Fix, once the author or coordinator picks the reading: key the limits by the chain rather than the task, for example a `chain` field in `Placement` holding the session ID of the person's start (`own.chain` for a session, the new session's own ID for hers), with `counts(project, chain)`; or keep per task and exclude the person's own depth-0 placements from `total`, and say in the plan that the cap is for ever.
Either is a few lines in G; the per-chain form changes `Placement`, which H1 and S consume verbatim, so it is cheaper before wave 3 than after.

### M-1 · Minor · Two "may start" deciders in one front door answer the opposite for both kinds of agent token

`ts/src/app/session-rules.ts:15-18` (`mayStart`, boolean: person yes, project token yes, session token no) and `ts/src/app/start-rules.ts:42` (`MayStart`, the launch verdict: project token never, session token yes within the rules); both are exported from `#app` (`ts/src/app/index.ts:69-70`).
The plan's prose for wave 3 still says "`mayStart` (G)" in H1's `launch` order and "re-runs `mayStart`" in `acceptStart`, and section 8 says "Every reader (H1's `launch` and `acceptStart`, S, O, and B's caller)" of it.
What a wave-3 builder can get wrong, checked: wiring `rules: () => mayStart` into `DispatchDeps` does not compile (probe: `TS2322: Type '(actor: Actor, _task: Task, _agent: string) => boolean' is not assignable to type 'MayStart'`), so the dependency itself is safe.
What does compile: a boolean pre-check `if (!mayStart(actor, task, agent))` inside `launch` or `acceptStart`; it would refuse every session's launch and every accepted held start (fail closed, and H1's listed tests would catch it), and it would let a project token past that line (harmless only because `rules(project)` refuses it next).
No path reaches a launch through `mayStart` alone: today it gates only `ProjectRuns.start` (`ts/src/app/runs.ts:46`), which records a run and mints a token and starts no process, and a session recorded that way has no placement, so `startRules` refuses it ("is not a live session lodge started", tested at `ts/tests/app/start-rules.test.ts:273-276`).
Fix: rename step 2's function to `mayRecordSession` (definition, `runs.ts:5` and `:46`, `index.ts:69`, `tests/app/runs.test.ts:11` and `:79-81`, `tests/app/front-door.test.ts:106`), with no change of behaviour, at the merge into `server-runner` or in G's fix round; and H1's brief names `startRules` and `DispatchDeps.rules`, never `mayStart`.
The rename is a name change only, so it does not touch what the dispatch forbade (the behaviour of `session start` and its tests).

### M-2 · Minor · The creator check of a session's start is untested in G, and a mutation that drops it survives

`ts/src/app/start-rules.ts:90`, `ts/tests/app/start-rules.test.ts`.
Mutation run: `ownTask(actor, task, id)` in place of `ownTask(actor, task, await context.tasks.creator(project, task.id))`; all 16 tests in `start-rules.test.ts` still pass.
With that mutation a session on `k-root00` starts sessions on any child of its task, including one the person or another session created, and on any task moved under its task.
Step 2's tests guard `ownTask` itself (dropping `creator === id` inside `ownTask` fails three of them), but not that `startRules` looks up the creator of the target task rather than something else.
Fix: one test, a child of the session's task whose creator is `null` (the person's) or `r-other0` is refused.

### M-3 · Minor · "Cloud is always held" holds only because `MODES.cloud` is empty

`ts/src/app/start-rules.ts:58-63`, `ts/src/core/runner-modes.ts:6`.
A session's `cloud` start is held today because `modeRank("cloud", "")` is null (`MODES.cloud` is `[]`), or because its own kind differs.
The plan's rule is "`cloud` always" (call 7); if a later slice gives `cloud` a ranked mode (for example `[""]` to make P's `hello` check uniform), a session with a `cloud` placement and a session actor (C2 is where cloud identity is built) would start `cloud` at once on its own machine.
Probe: a placement of kind `cloud`, mode `""`, as a session actor, starting `cloud`: held today, through the null rank only.
Fix: `if (agent === "cloud") return false;` at the top of `atOnce`, and a test with a `cloud`-kind own placement.

### M-4 · Minor · An unknown stored `starts` value reads as the permissive one

`ts/src/store/starts-settings.ts:24`: `row?.value === "held" ? "held" : "at-once"`.
Any stored value other than `held`, for example a third value added in step 5 and read by an older server after a downgrade, or a malformed event, reads as `at-once`, the setting that lets sessions act without her.
`applyStartsSettingEvent` (`ts/src/store/placement-events.ts:52-62`) stores the event's `value` unchecked.
Fix: no row gives `at-once`; a row whose value is not `at-once` gives `held`.

### M-5 · Minor · The person's starts are not shown to be outside the limits, and an unassigned task is untested

`ts/tests/app/start-rules.test.ts:90-121`.
No test has the person start at 4 live or 10 total under the root, so a mutation applying the limits to her too would not be caught; the plan says the limits are on starts by sessions.
The `task.assignee === null` branch (`start-rules.ts:69`) has no test (the "no runner" test assigns to `ada` and puts only `bo` online).
Fix: two `expect`s in the existing tests.

### M-6 · Minor · Who changed the `starts` setting is not recorded

`ts/src/store/starts-settings.ts:29`: the `run-starts-setting` event's actor is `"server"`.
This setting is the one that widens what sessions may do without her (call 9: "changed only by the person"), so the event log should say which person changed it, the more so with several members (I-1).
The plan's port has no actor (`set(project, value)`), so the builder followed it.
Fix, if the coordinator agrees to widen the verbatim port: `set(project, value, actor: Actor)`, with `actorText(actor)` in the event's actor column; O's operation passes the person.

## The builder's calls

1. **`mayStart` kept, the launch rule in `startRules`.** Sound.
   Step 2's real `mayStart` gates `session start`, which records and does not launch, and the plan's own A2-3 separates the two acts; moving the body would have made `session start` refuse project tokens, against step 2's call 10 and its tests.
   The name should still change (M-1), since the plan's vocabulary uses `mayStart` for the launch throughout.
2. **`StartContext.tasks` is `Pick<Tasks, "creator">`.** Sound; `TaskShown` carries no creator, and the task arrives as the argument. The wiring site (O, `main.ts`) holds the `Tasks` port already.
3. **Placement and starts-setting events with actor `"server"`.** Acceptable for placements, whose body names starter, parent, root, and depth; for the `starts` setting it loses who widened the rule (M-6).
4. **`place` refuses a session with no run and a second placement; `started` and `relayedUpTo` refuse an unplaced session.** Sound. `place` does not refuse an ended run, which is harmless: liveness is read from the run, so such a placement is never live.
5. **`run-relayed` keeps the maximum in the projection.** Sound, and matches H1's own check.
6. **`below` walks through ended placements.** Sound and the safer reading: a live grandchild under an ended child is still stopped (tested, `ts/tests/app/placement-contract.ts:79-90`).
7. **`liveCloud` answers cloud placements before `started`.** Sound; T skips those without an ID.
8. **The person's runner is the first online one with the kind.** Fine for one person; see I-1 for another member.
9. **A session whose placement task differs from its token's task is refused.** Sound as a guard; the mutation that drops it fails one test.
10. **The limits count placements only; open `start` items are H1's.** Matches `recheck2` m-d's split; H1's brief must carry it, since nothing in G's types reminds H1 to add them.

Ended placements cannot be revived: liveness is the run's `ended`, `runRefusal` refuses every change to an ended run and a second `started` under an existing ID (`ts/src/app/run-model.ts:117-125`), IDs are minted unused, and `place` refuses a second placement of a session.

## For the author

- I-1: may another member of the project launch a session on her machine without her click? The code says yes today; one line makes it held or refused.
- I-2: is the cap of 10 per task for ever (and counting her own launches), or per chain from one of her starts?
- M-6: whether the `starts` setting's event names the person who changed it (a change to the plan's verbatim port).

## Test time

`tests/app/start-rules.test.ts` 16 tests in 86 ms, `tests/app/placements.test.ts` 6 in 91 ms, `tests/store/placements.test.ts` 11 in 460 ms, `tests/store/database.test.ts` 12 in 197 ms, each alone on this machine under load.
No real waiting, no spawn, no compile, in-memory databases; the store file migrates once per test (about 35 ms each) through `tests/store/support.ts:18`, as the other store files do, which keeps it well under a second.
The contract runs once on the fake and once on SQLite, as section 6 asks; no case is repeated in an api or e2e layer.

## Also seen

- `ts/src/store/placements.ts:20-37`: `live` passes every candidate session ID as one `IN (...)` list, and `liveCloud` (`:111-114`) and `liveOn` read every placement ever made across all projects before filtering; after tens of thousands of placements this nears SQLite's variable limit and reads the whole history on each runner reconnect. A join on `runs` with `json_extract(body, '$.ended') is null`, or an `ended` column, would read only live rows.
- `ts/src/store/placement-events.ts:42-46`: the upsert updates `cloud` and `body` but not `machine`, `root`, or `thread`, so a second `run-placed` for one session (impossible through `place`, which refuses it) would leave the columns and the body disagreeing; `counts` reads `root` from the column, `ofSession` from the body.
- `ts/src/store/placements.ts:66-79`: `place` does not check that the run's task equals `placement.task`; H1 supplies both, and the guard at `start-rules.ts:88` would refuse a mismatched session, so this is only a cheaper place to catch an H1 bug.
- `ts/tests/app/placement-fakes.ts:12`: `MemoryPlacements.ended` is keyed by session ID alone, not project and session; harmless while IDs are unique per server, but the fake and the store differ there.
- `ts/tests/app/placement-fakes.ts:76`: `MemoryStartsSettings.values` is public and read by no test.
- `ts/src/app/index.ts:69-70`: `export *` from `start-rules.ts` puts `MayStart` beside `mayStart` in the one barrel; an editor's auto-import of `mayStart` offers step 2's boolean (M-1).
- The builder's own "Also seen" about `hasProject` being written four times (`runs.ts`, `artefacts.ts:32`, `tasks.ts:33`, `read-tree.ts:7`) stands; G itself reuses the one in `runs.ts` rather than adding a fifth.
- The plan's section 8, slice G, still says "G moves its body to `start-rules.ts` and leaves the name" and lists "B's caller" as a reader of the verdict; both contradict A2-3 and the real step 2, and should be corrected in the plan before H1's brief is written.
