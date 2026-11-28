# Step 4, wave 3, slice H1 · Dispatch: security review

Counts: Blocker 0, Important 4, Minor 8.

Reviewer: Claude Opus 5.5, security angle first, then correctness, the builder's calls, tests, and test time.
Branch `server-runner-h1` at 44e3908, base `server-runner` at a81692f; diff `git diff a81692f..44e3908`.
Probes ran as bun tests against the slice's own world (`tests/app/dispatch-world.ts`) in a scratch worktree, `review-h1-probe`, removed at the end; each finding says whether it was run or read.
The slice's 63 tests (its six files plus `start-rules.test.ts` and `start-limits.test.ts`) pass in 0.21 s together.

## Findings

### I-1 · Important · A session ended by its own `session-end` never ends its tree; its `exited` is then dropped

Handle: `ts/src/app/dispatch.ts:177-180` (`exited` looks the session up through `placedOn`, `:73`, which reads `liveOn`, live placements only); the run is ended outside dispatch by `ts/src/api/sessions.ts:124-125` (`session-end`), which the SessionEnd hook sends for every session that has `LODGE_SESSION` set (`ts/src/cli/hook-send.ts:15-31`, `ts/src/hook/report.ts:60`).
Case (run): a launched Claude Code session `S` with the hooks installed starts a child `K` and asks for a held cloud start, then exits normally.
The SessionEnd hook ends `S`'s run first; the runner's `exited` for `S` arrives next and `placedOn` answers false, so `endTree` never runs (H2 drops the frame for the same reason, `server-runner-h2` `ts/src/api/runner-hub.ts:133-134`).
Probe A printed `stops []`, `kid live true`, and the held start still open.
What follows: `K` runs on with a live token after its parent has gone; `S`'s open `start` items stay in her list (they close only when she tries to accept one); `S`'s `started` item is never closed; and a `reply` frame carrying `S`'s last result that reaches the server after the hook's HTTP call is dropped by the same `placedOn` check (`dispatch.ts:156-158`), so the session's final answer can be lost.
The plan's rule is that "every end of a session, by `stop`, by `exited`, or by `welcome`, goes through one function" (section 8, H1); the hook end is a fourth path the plan did not name, and it is the commonest one.
Fix: in `exited`, find the placement by session whether or not its run is live (`ofSession`, then `placement.machine === machine`), and run `endTree` with the named run's `endRun` skipped when it has already ended; make `endTree` tolerate an already-ended run (see M-1); and have O's `session-end` operation, for a placed session, call the same end function, so the tree ends whichever end arrives first.
A test: end `S`'s run through the `Runs` port, then `exited`; `K` is stopped and the item closed.

### I-2 · Important · The limit's count of open start items leaves out items asked by sessions that have ended, so a chain fills her list past 10

Handle: `ts/src/app/dispatch-launch.ts:60-68`: `members` is `chain.top` plus `placements.below(project, chain.top)`, and `below` answers live descendants only (`ts/src/store/placements.ts:116-130`).
Case (run, probe B): the top session `T` places asker `A1`, which asks held cloud starts until refused (8), then ends itself through `session-end`; `T` places `A2`, which asks 7 more, and so on.
After three askers the list held 21 open `start` items; continuing to the 10-placement bound gives 8 + 7 + ... + 1 = 36.
The plan's guarantee (call 8, `recheck2` m-d) is that "a session cannot fill her list with held starts".
The items cannot be launched (accepting one closes it `ended`, `dispatch.ts:102-105`), so this is clutter in her list rather than a start, but it is exactly what the rule was written against.
Fix: count open `start` items whose starter is any member of the chain, ended ones included: `chainOf(all, session).members` already gives that set (`ts/src/app/placements.ts:58-73`); the cheapest form is a `members` list in `Placements.counts`' answer, or a `chain(project, session)` read.
I-1's fix (closing an ended session's items) shrinks the case but does not close it, since an item survives any end that does not go through dispatch.

### I-3 · Important · A launch in flight survives a stop of its starter

Handle: `ts/src/app/dispatch.ts:130-141` (`stop` runs outside the per-root chain) and `ts/src/app/dispatch-launch.ts:85-123` (`begin` does not look at the starter again after `startRules`).
Case (run, probe G): `S` launches a same-kind child; while the launch is between the rules and `placements.place` (the brief read, `startRun`, and the thread write lie there), the person stops `S`.
`endTree` reads `below(S)` before the child is placed, ends `S` alone, and the launch then places the child, sends `start` with a live token, and answers `started`: the probe printed `stopped ["r-r00t00"]`, `child live true`, `parent live false`, `child token revoked false`.
A prompt-injected session that launches in a loop has a good chance to land one in that window, and the person's stop is the containment section 5 relies on ("stoppable as a tree").
The child is still flagged to her and stoppable, which is why this is not a Blocker.
Fix: run `stop`'s `endTree` inside the chain of the named placement's root (`inChain(project, named.root, ...)`), so it cannot interleave with a launch of that root; and in `begin`, after `place` and before `hub.start`, end the run and refuse when the starter's placement is no longer live (`ofSession(starter).live`), which also covers an end through `session-end` (I-1).
A test: hold `place` on a promise, stop the starter, release; the child's run is ended and no `start` was sent.

### I-4 · Important · `lastEventOf` covers less than the brief, so agent text she never read reaches the session

Handle: `ts/src/store/last-event.ts:12-22`: the family is the task and its children (`tasks` rows), and threads count only when `about` is one of them.
The brief reads more (`ts/src/app/brief.ts:76-110`): the newest version and name of each artefact of the task, the current decisions whose work item is the task, the open threads about the task, its artefacts, and its sessions, the sessions' reported status and steps, and the parent's title and step.
Case (read, not run against the store): after she reads the task, an agent uploads an artefact named with an instruction, or opens a thread about the task's artefact or about a session, or reports a session status; her launch with the `seen` she holds passes, and the text is in the first message of the session.
Section 5 names exactly this defence: "Agent-written text in a brief (task text, threads, artefact names) ... and the person's launch is refused if the task changed after she read it."
The plan's call 11 lists only "the task, its children, or its threads", and the builder followed it (call 12), so this is a gap between the plan's call and its threat sketch; it is Important because the text is labelled as agent-written (the bar frame) but still unseen by her.
Conversely, threads about the children are counted though the brief does not show them, which only refuses more.
Fix: compute the last event over what the brief reads: task and parent events, artefact upload events of the task's artefacts, the run events of the task's sessions, work threads about the task, its artefacts, and its sessions, and decision events with the task as work item; or have the brief answer the highest sequence it read, and compare against that.
For the author: whether call 11 is "what the brief shows", as section 5 reads, or the narrower list.

### M-1 · Minor · `endTree` stops halfway when a run below has already ended

Handle: `ts/src/app/dispatch-tree.ts:27-32`; `Runs.change` refuses a change to an ended run as a Conflict (`ts/src/app/run-model.ts:125`).
Case (run, probe C): `S` with child `K` and grandchild `G`; `K`'s run ends (its own `session-end`) between `below` and its `endRun`; `stop(ada, S)` throws `Conflict: session r-k1d001 has ended`, `G` is never stopped or ended, and no start item is closed.
Fix: treat "already ended" as done for that member and carry on (catch the Conflict, or read `runOf` first); I-1's fix needs the same.

### M-2 · Minor · `welcome` answers as kept a session its own tree end has just ended

Handle: `ts/src/app/dispatch.ts:143-152`: the live list is read once, so a child later in it is pushed to `kept` after its parent's `endTree` ended it.
Case (run, probe D): `S` and its child `K` on one machine, `welcome(m, [K])`: `S` is missing, its tree ends `K`, and the answer is `["r-k1d001"]` with `K` ended.
The `stop` sent to `K` reaches the runner first, so `K` stops anyway, but the answer tells the runner to keep a session the server has ended.
Fix: re-check `ofSession(...).live` before pushing to `kept`, or build `kept` after the loop from `liveOn(machine)`.

### M-3 · Minor · A refused or lost start leaves an open question in her waiting list

Handle: `ts/src/app/dispatch-launch.ts:98-105, 141-147`.
The opening message raises a question by the session, so the thread waits for the person (call 17), and on `refused`, `lost`, or a failure after the write nothing closes it.
Case (read): a session's at-once starts refused `busy` by its runner, up to 10 per chain, each leave "lodge opened this thread for session r-..." in her list for a session that never ran.
Fix: on any end inside `begin`, close the thread with a lodge sentence naming why (`writeMessage` with `close`), or open the thread only after `started`, with the placement written with it.

### M-4 · Minor · `launchRuns.startRun` is a second copy of `ProjectRuns.start`'s recording step

Handle: `ts/src/app/dispatch-runs.ts:42-51` against `ts/src/app/runs.ts:48-55`: the same `mintUnused` over `runs`, the same `mint`, the same `RunStart` and `port.start`, without the rule.
Every check `ProjectRuns.start` makes is still made on the launch path (task exists and not done in `launchable`, `dispatch-launch.ts:44-46`, and again in the store's `start`; the rule replaced by `startRules`), so this is not a bypass; it is two implementations of "record a run and issue its token".
Fix: factor `ProjectRuns.start`'s lines 48-55 into one exported function taking the port, IDs, and mint, called by `ProjectRuns.start` after `mayRecordSession` and by `launchRuns` directly.

### M-5 · Minor · Failures after the mint that leave a token live or a run open

Handles: `ts/src/app/dispatch-runs.ts:46-53` (a cloud run is recorded, then `revoke` is called; if `revoke` throws, `begin` is not yet in its `try`, so the run stays open with no placement and a live token whose secret nobody holds); `ts/src/app/dispatch-launch.ts:137-139` (an `endRun` that throws in the `catch` replaces the first error and leaves the token live, as the builder notes); `dispatch-launch.ts:149` and `ts/src/app/dispatch.ts:65-66` (after `started`, a throw from `placements.started` or `items.flag` leaves a running session with no `started` item in her list).
None is reachable by an attacker that I found; each leaves state the plan says cannot exist (an unflagged session start, a run with no placement).
Fix: move the cloud revoke inside `begin`'s `try` (or into `Runs.start`'s write); in the `catch`, run `endRun` in its own `try` and rethrow the first error; write the `started` item before `placements.started` and end the session if the flag write fails.

### M-6 · Minor · A launch's subject is dropped when the start is held, and is checked only after the mint

Handle: `ts/src/app/dispatch.ts:49-52` (`wait` keeps no subject, and `acceptStart` passes `subject: null`, `:119-127`); `ts/src/app/dispatch-launch.ts:98-105`.
Case (read): a session asks for a start with its thread on artefact `a-...`; the start is held; when she launches it, the thread is on the task.
A person's launch naming an artefact of another task mints a token, then the write path refuses it (`sessionMayWriteAbout`, `ts/src/app/work-threads.ts:51-65`) and the run is ended: correct, but a refusal that could have come before any write.
Fix: check before `startRun` that the subject is an artefact of the task; either keep the subject on the start item or refuse a held launch that names one.

### M-7 · Minor · The brief port is an untyped string, and a cloud brief over 120 KiB is not refused before the mint

Handle: `ts/src/app/dispatch-model.ts:51` (`brief: (project, task) => Promise<string>`); `ts/src/app/dispatch-launch.ts:86-89` checks only `BRIEF_LIMIT`.
The framing that keeps hostile task text from posing as lodge (the bar on every supplied line, `ts/src/app/brief-text.ts:34-42, 124-125`, and the runner's `lodgeLine`, `ts/src/runner/local-agent.ts:55-61`) is applied outside dispatch, so nothing in H1 stops the wiring slice passing `task.text` itself.
`briefText` caps at 50 000 characters, which is up to about 195 KiB of UTF-8, above `CLOUD_ARGUMENT_LIMIT` (`ts/src/core/runner-messages.ts:8`), so a cloud start can be minted, placed, and then refused by the runner.
Fix: have `brief` answer a `Brief` and call `briefText` inside dispatch (one place that frames it), or type the port's answer as a branded `BriefText`; refuse a cloud brief over `CLOUD_ARGUMENT_LIMIT` minus the lodge line before `startRun`.

### M-8 · Minor · The dispatch world's placements are live by a set the test's `endRun` fills, not by the run

Handle: `ts/tests/app/dispatch-world.ts:136-139` and `ts/tests/app/placement-fakes.ts:13-24`, against `ts/src/store/placements.ts:20-38`, where liveness is the run's `ended`.
An end through the `Runs` port alone (I-1's case) leaves the fake's placement live, so no test in the slice can show I-1, I-2, or M-1 without also touching `placements.ended`.
Fix: let `MemoryPlacements` read liveness from the `MemoryRuns` it is given, as the store does.

## Verdict on the builder's calls

1. Runs recorded through the `Runs` port, never `ProjectRuns.start`: sound; each check `ProjectRuns.start` makes is still made on the launch path (M-4 names them), and `mayRecordSession` is on no launch path. `startRules` is the only launch decision: `launch` and `acceptStart` are the only callers of `begin`, both after `rules(...)` answered `allowed`; no boolean pre-check or `mayRecordSession` path leads to `begin`. The duplication is M-4.
2. `runOf` answers role null: sound while the minter mints session tokens with `role: null` (`ts/src/api/sessions.ts:73-86`).
3. `endRun` by `person("server")`: sound; matches the wave rule that lodge's own events use the actor `server`.
4. Thread before placement: sound, since `Placement.thread` is required; the orphan thread it can leave is M-3.
5. Cloud token minted and revoked at once: sound; I found no window in which it is usable, since the secret never leaves `startRun` (only the hash is stored, and the `Start` frame for cloud carries `token: null`); the revoke failure path is M-5.
6. Limit by chain membership: right in intent, wrong in the member set (I-2).
7. `acceptStart`'s handling: sound; it authorises on the stored `item.person` (`ts/src/app/start-items.ts:78-88`), refuses a reassigned task, re-runs the rules as the asking session, and closes the item `launched` only when the close succeeds, so a dismiss racing an accept, or two accepts, give one start and one NotFound (run, probe F: `["started","NotFound"]`, one `start` sent).
8. Done task refused, brief bounds before the mint: sound.
9. No `clock`, `tasks` narrowed: sound.
10. `stop`'s order: sound; a session learns whether a session ID exists before Forbidden, which it can already list.
11. `relayed` for cloud from `liveCloud`: sound only together with H2, which accepts a cloud `relayed` only from the machine its last `say` went to (`server-runner-h2` 23b0dcf, `ts/src/api/runner-hub.ts:139-148`); dispatch alone moves any cloud session's cursor from any machine (run, probe E: `relayed 999` from `m-bo0000`). Worth a line in the `HubEvents` comment that the hub has checked the machine.
12. `lastEventOf`'s scope: follows call 11's words, short of section 5's (I-4).

## The dispatch's specific questions

- Held starts: nothing minted, nothing sent, the item written for the task's assignee (`StartItems.wait` stores `person`); a start on an unassigned task is refused in `launchable` before any write (`dispatch-launch.ts:45`). Confirmed by the builder's tests and by reading.
- Racing two starts: serialised per root (the probes and the builder's queue tests agree); the race that is left is with `stop` (I-3) and with ends outside dispatch (I-1).
- Depth: `startRules` refuses at `MAX_DEPTH` (`start-rules.ts:96-97`), and `acceptStart` asks the rules again as the asking session.
- `mintedBy` and cascade: `LaunchRunsDeps.mint` takes only `(session, task)` (`dispatch-runs.ts:29`), so a child's token cannot name its starter's token, and `revokeTokenIn`'s cascade (`ts/src/store/accounts.ts:33-55`, one level) never reaches a session's children; dispatch relies on `endTree` alone, which is why I-1 and I-3 matter.
- `reply` text: stored as written through `writeMessage`, which trims (`cleanText`, `ts/src/core/threads.ts:165-167`); it is cleaned where it is printed, by `suppliedLines` in `ts/src/cli/thread-output.ts:17`, and through `textContent` on the page (`ts/src/api/page.js:36`), and inside a later brief by `brief-text.ts`. That is the convention every thread message follows, and an agent can already write the same text with `lodge reply`; cleaning at write would alter the stored words. No finding.
- Brief framing: H1 passes the brief through; the frame is `briefText`'s and the runner's (M-7 for making H1 enforce it).
- Renamed test IDs: the five old IDs held letters outside the ID alphabet, and the new ones are renamed consistently in `start-world.ts` and the three uses in `start-rules.test.ts:140-157`; the creators map still names the child session as the grandchild's creator, so G's tests mean what they meant; `start-rules.test.ts` and `start-limits.test.ts` pass.

## Tests

- Every test file of the slice failed at import before its code, as the report says; the import failure proves only that the export was missing, so I read the assertions: each checks the behaviour it names.
- Untested: I-1 to I-3 and M-1 to M-3 (no test ends a run outside dispatch, stops during a launch, or checks the thread after a refusal); a subject on a held start; a brief at the cloud limit.
- `dispatch-tree.test.ts` checks the order of `stop`'s answer but not that an already-ended member is skipped.

## Test time

The six files take 0.21 s together, none over 0.05 s; no real waiting, no spawn, no compile; `later()` in `dispatch-world.ts:219-225` settles by hand. Nothing to cut.

## For the author

- Call 11's scope (I-4): the task, its children, and their threads, as the call says, or everything the brief shows, as section 5 says.
- Whether a session's own `session-end` ends its tree (I-1): the plan lists stop, exit, and `welcome`; the hook end comes before the exit on every normal end.
- Whether a session-started session's token should be minted by its starter's token (`mintedBy`), so a revoke of the starter's token reaches it; today the cascade is one level and dispatch does not use it.

## Also seen

- `ts/src/app/brief-text.ts:43-52`: the task's title, text, and step carry no writer, while `lodgeLine` (`ts/src/runner/local-agent.ts:59`) says each part names its writer; threads and decisions do name theirs. Step 2's and L's, not H1's.
- `ts/src/app/dispatch.ts:23-35`: the chain key is project and root task, and two chains of one root task share it, which serialises more than needed; harmless.
- `ts/src/app/dispatch-launch.ts:38-49`: `launchable` answers "has no assignee", "is done", or "changed" before the rules refuse a project token; a project token reads tasks anyway, so nothing leaks.
- `ts/src/app/dispatch.ts:98-107`: the person's own waiting start (`starter: "person"`) is launched as the accepting person, so the person who asked for it (a non-assignee) is not recorded as its starter anywhere after the item closes.
- `tests/core/tasks.test.ts:29` and `tests/store/tasks.test.ts:26` use `k-child0`, which the task store accepts, as the builder notes: the task store does not check the ID alphabet of a task it creates.
- H2 drops `exited` for a session that is not live (`server-runner-h2` `ts/src/api/runner-hub.ts:133-134`), so I-1's fix needs a matching change there.
