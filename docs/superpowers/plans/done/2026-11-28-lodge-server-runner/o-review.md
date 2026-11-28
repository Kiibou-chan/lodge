Counts: Blocker 0, Important 4, Minor 9

# Step 4, slice O: security review

Reviewer: Claude Opus 5.5, one agent, no subagents.
Branch `server-runner-o` at aa5c795, diff `c608c01..aa5c795`; probes and mutations ran in a detached scratch worktree, `review-o-scratch`, removed at the end.
Every claim marked "probe" or "mutation" was run; the probe files went with the worktree, and their bodies are summarised where they matter.

## Findings

### I-1 (Important) · A project token stops any lodge-launched tree through `session-end`, and the named session's own process is never stopped

Handle: `ts/src/api/sessions.ts:124-128` calls `dispatch.sessionEnded`, which runs `endTree(..., stopNamed: false)` (`ts/src/app/dispatch.ts:41-43,155-158`, `ts/src/app/dispatch-tree.ts:28-31`); `ProjectRuns.end` lets any project token end any run (`ts/src/app/runs.ts:74-78`, the session check binds session tokens only).

Case (probe, `runnerWorld`): the person launches session R; R launches child C at once; the project token's `session-stop {session: R}` answers 403 "only the signed-in person may session-stop"; the same token's `session-end {session: R}` answers 200, sends `stop` for C to her runner, ends C's placement, ends R's run, and sends nothing for R.
Afterwards the person's `session-stop {session: R}` answers 409 "session r-… has ended", while `machines-online` still counts R among the sessions the runner holds.
Second probe: the session ending itself with `lodge session end` mid-run (the agent decides it is done, its process stays) also sends no `stop` for itself; the page lists it as "Ended" with no Stop button, and the runner keeps the process, its folder busy and one of her two session slots taken, until the runner next reconnects.

What it breaks: call 7 and section 5 say a project token stops nothing (`dispatch.stop` refuses it, `dispatch.ts:139-140`), and every cloud session holds the project token (call 25), so any cloud session, or anyone with the environment's token, can SIGTERM her local agents' children at will.
Before O the same call only ended the run's record; O adds the signals to her machine.
Once C2 lets a project token name a cloud session, the same path ends any cloud tree by claiming its ID.

Fix, test first:
1. In `session-end`, call `sessionEnded` only when the actor is the session itself or the person; for a placed session, refuse a project token with one sentence ("a project token ends no session lodge launched; the person stops it on the page"), checked before `runs.end` so the record is not ended either. `projectTokenOf(actor) !== null` is the test, so it survives C2.
2. `sessionEnded` stops the named local session too (`stopNamed: true` for this caller; `exited` and `welcome` keep `false`). The hook sends `end` last (`ts/src/hook/report.ts:57-60`), so a stop that reaches a process already exiting costs nothing.
Tests: the project-token case above (403, no `stop` frame, R still live); and the session's own `session-end` sends `stop` for itself and for its children.

### I-2 (Important) · The page's Stop on a started item stops the session, then shows an error and leaves the item

Handle: `ts/src/api/page.js:204-207`.
`endTree` closes the session's `started` item as `stopped` (`ts/src/app/dispatch-tree.ts:33-40`), so the `start-confirm` sent after the stop always fails.
Case (probe): a session's child is started and flagged (item 16); `session-stop` on the child answers `["r-777777"]`; `start-confirm {item: 16}` then answers 404 "no open start item 16 in project work".
On the page, `result` throws, the status line shows that 404 sentence after a stop that worked, and `waiting()` and `sessions()` are not run, so the item stays with its Confirm and Stop buttons, the second of which now answers 409.
This is the control call 9 promises ("shown to her as started, with a way to stop it"), and no page test clicks it.
Fix: Stop sends only `session-stop`, then refreshes (`answered(api.stop(...))`); a page test with a session's flagged start clicks Stop and expects the `stop` frame, an empty status, and no item.

### I-3 (Important) · `page.js` went from 293 to 411 lines, past the 300-line limit, outside the size check

Handle: `ts/src/api/page.js` (411 lines by `wc -l` at aa5c795, 293 at c608c01; the report says 402); `ts/tests/structure/calls.ts:225` and `ts/tests/structure/table.ts:13` check `.ts` files only.
Plan section 7: "a module that would pass the limit is split in the slice, never by raising it"; a `.js` module escaping the check is the limit raised by omission, and this is the file through which every supplied text reaches the person.
Should the check cover it: yes; add `src/**/*.js` to the size walk, with a planted 301-line `.js` file as its failing test.
Where to split, with no new route and no CSP change: `page.ts` imports several text files and joins them into the one `SCRIPT` served at `/page.js`, so the parts share top-level names as today.
- `page-passkeys.js`: `decode`, `encode`, `credentialJSON`, `register`, `signIn`, and the passkey listeners (about 90 lines).
- `page-sessions.js`: `startControls`, `launchedText`, `answered`, `sessionLine`, `sessions`, `machines`, and the launch form's listeners (about 130 lines).
- `page.js`: `api`, `result`, `element`, `action`, `button`, `detail`, `waiting`, `tokens`, `hold`, `draft`, `signedOut`, `refresh`.
`ts/tests/api/page.test.ts:52-54` (the ban on `innerHTML` and the rest) reads the served `SCRIPT`, so it keeps covering every part.

### I-4 (Important) · Every refused or lost start leaves a thread in her waiting list for a session that never ran

Handle: `ts/src/app/dispatch-launch.ts:111-118` (H1's code, reached through O's operations and shown on O's page): `begin` opens the session's thread before asking the runner and, on `refused` or `lost`, ends the run but leaves the thread open.
Case (probe): a runner answers every start `refused { reason: "busy" }`; the launch answers "the runner refused the start (busy); session r-444444 ended"; `waiting-across` then lists a `thread` item q-111111 by r-444444, "lodge opened this thread for session r-444444; its replies and your answers go here.", with a Reply answer.
A reply she writes there reaches nobody; every `busy`, `mode-off`, or lost start adds one such item.
Fix: when `begin` ends a session that never started, close its thread with lodge's sentence ("session r-… never started: the runner refused it (busy)"); a test that a refused start leaves nothing in `waiting-across`.
The coordinator's call whether this is a fix round on O or a note for T, which owns the thread.

### m-1 (Minor) · A lost start's late frames are still written (the builder's finding for the coordinator)

Handle: `ts/src/app/dispatch.ts:172-184` drops a reply only after `exited`; the second test of `ts/tests/api/runner-wiring.test.ts` pins the present behaviour.
What already holds: a late `started` for a start the hub gave up is answered with `stop` (`ts/src/api/runner-hub.ts:137-147`), and the next `welcome` stops it too, since its placement has ended.
What does not: between the late `started` and its `exited`, and for any reply with no `started` at all, the session's replies land in its thread after the person was told "session r-… ended".
The safe rule, which I share with the coordinator's leaning: a lost start is torn down at once, the runner is told to stop that session, and its late frames are dropped.
It touches:
- `begin` in `dispatch-launch.ts`: on `lost`, `deps.hub.stop(b.machine, session)` for a local kind (a stop for a session the runner does not know is dropped there), and a new dependency that marks the session as given up;
- `dispatch.ts`: the mark is the existing `exitOf`, so `reply` (`:173`) drops its frames; `relayed` wants the same check, since a given-up session has nothing to relay;
- `runner-wiring.test.ts`: the second test's last assertion flips to `not.toContain("Started late")` and adds the `stop` frame.
The `exits` set is in memory and capped at 4096; after a server restart the reconnect's `welcome` stops such a session, so a memory-only mark is enough.
A `refused` start needs nothing: the runner started no process.

### m-2 (Minor) · `endReason` reads a field nothing writes

Handle: `ts/src/api/runner-operations.ts:28-33`; `Run` has no `endReason`, and `grep -rn endReason ts/src` finds only this reader and the page.
The cast `(run as Run & { readonly endReason?: unknown })` hides that from `tsc`, and the page test injects the field by replacing `options.runs.runs` (`ts/tests/api/page-sessions.test.ts`, second test), so the test proves a value no store produces.
The merge list for O (item 8) asked for the field on `exited`, stored with the placement's end; neither part is here.
Fix: either do it (a `reason` on `exited` in `src/core/runner-messages.ts`, written with the placement's end, then this reader typed), or remove the reader, the page line, and the test, and leave the item to W or T with a ledger line.
The cleaning itself (`oneLine`, 500 code points, shown as "The agent's own words") is right for when it lands.

### m-3 (Minor) · `session-launch` keeps project tokens out only because their actor has no session today

Handle: `ts/src/api/agent-launch.ts:21-25`.
The check is `actor.session !== null` and a live placement; a project token passes as `session: null` today (`ts/src/api/auth.ts:34-35`).
C2 makes a project token name a live cloud session (call 25), which gives that actor a session; if that session has a live placement the check passes, against call 7's "a project token never starts".
Fix now, one line: refuse when `projectTokenOf(actor) !== null`, with the same sentence; the existing `a_project_token_starts_no_session` covers it, and C2 adds the cloud-claim case.

### m-4 (Minor) · Several refusal tests aim at objects that do not exist, so their "nothing happened" assertions are empty

Handle: `ts/tests/api/runner-operations.test.ts`, `PERSON_ONLY`: `session-stop` names `r-000000` and `start-accept` names item `"1"`.
Mutations (each check removed for one operation only, `git checkout` between): membership skipped for `launch-read` and for `start-accept`; the Origin check skipped for `launch-read`, `start-accept`, `session-launch`, and `session-stop`; the agent-token check skipped for `launch-read` and for `start-accept`. Each fails exactly its own test, 25 pass and 1 fail every time.
So every check has a test that sees it; but without the Origin check, `start-accept` and `session-stop` fail with 404 for the missing object, not by doing what the attacker wanted, and the asserts "no start sent" and "starts unchanged" cannot fail there.
Fix: the cross-origin and agent-token cases for `start-accept` use a real waiting item and assert it is still open and no `start` frame went out; for `session-stop`, a live session and no `stop` frame.

### m-5 (Minor) · `sessions` reads each run's placement in its own transaction

Handle: `ts/src/api/runner-operations.ts:50-53`: `runs(project)`, then `placements.ofSession` per run; every run counts, launched by lodge or not.
A project with a few hundred runs costs a few hundred read transactions per project on every page refresh and after every button.
Fix: one `Placements` read of the project's placements with their `live` flag, joined in memory with the runs.

### m-6 (Minor) · The 404 without runners gives advice that cannot help

Handle: `ts/src/api/runner-operations.ts:24`, "no runners on this server; start it with lodge server serve".
In production `main.ts` always builds runners, so only an embedding or a test world without them reaches this, and there `lodge server serve` is not the cure.
404 is acceptable: the answer is the same whatever the request names, so it leaks no machine or project; but with "not-found" a client cannot tell "no such operation" from "this server has none".
Fix: "this server was started without runners; it launches no sessions" (one sentence naming the state), or make `runners` required in `ApiOptions` and drop the branch, which also removes the page's dependence on it (m-8).

### m-7 (Minor) · Launch form details

Handles: `ts/src/api/page.js:224-231` and `:374-385`.
- "Read the brief" on a start item appends another `<pre>` and another Launch button on each click.
- The launch form keeps the agent chosen when the brief was read (`launching.agent`, `:381`); a change to the Agent select before Launch is ignored without a word.
Fix: replace the item's brief and Launch on each read; hide Launch again when the Agent, Project, or Task field changes.

### m-8 (Minor) · One failing project now blanks the token and machine lists

Handle: `ts/src/api/page.js:328-330`: `sessions()` runs before `tokens()` and `machines()`, and throws on the first project whose `sessions` call fails (a project she is not a member of, since `projects` lists every name, `ts/src/api/person.ts:70-71`; or a server without runners).
Before O only the held section, which runs last, broke that way.
Fix: catch per project in `sessions()` and show the sentence on that project's line, or run `sessions()` after `machines()`.

### m-9 (Minor) · The runner ports are assembled in three places

Handles: `ts/src/main.ts:155`, `ts/tests/api/world.ts:89`, `ts/tests/e2e/server.ts:90` (the same four ports each time: `SqlitePlacements`, `SqliteStartsSettings`, `lastEventOf`, timers).
A port added later must be added three times, and a test world can drift from `main`.
Fix: `runnerPorts(database, clock, timers)` in `#store` (or beside `runnersFor`), used by all three.

## Verdicts on the builder's calls

- `Runners` carries `placements`, `timers`, and `read`: sound; each has a reader (`agent-launch.ts`, `setup.ts`, `runner-operations.ts`), and `read` keeps the brief's assembly in the one place `begin` also uses.
- `launch-read` answers `{seen, brief}`: sound.
  Who may read it: the signed-in person only (`person.ts:41-42`), a member of the project (`settingsFor`), from this server's origin (`sessionActor`); agent, session, and machine tokens are refused before the operation runs.
  The brief holds other agents' and other sessions' text about that task, which `taskBrief` already gives the person and a project token for any task (`ts/src/app/brief.ts`, "A person and a project token read any task's brief"), so nothing new is exposed.
  It cannot reach another project's task: tasks, artefacts, runs, and the store are all read for the named project, and a task of another project answers "no task named".
  `taskBrief` is called as `person("server")`, which passes `ownTask`; harmless while only persons reach it, but if a session-token caller is ever added, the brief must be read as the caller, not as lodge.
  `seen` is read before the brief, so an event between the two reads gets the launch refused, the safe direction.
- `sessions` answers `{starts, sessions}`, live first then 20 ended: sound; its cost is m-5.
- The page test is a unit test over a fake DOM: sound and cheaper than e2e.
  Would it catch an injection: not by itself, since the fake `Node` has no `innerHTML` and no test feeds markup; what catches one is `page.test.ts:52-54`, which refuses `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, and `Function(` in the served script.
  I read every new line of `page.js`: every supplied value (brief, refusal reason, IDs, machine label, `linkReplaced`, `endReason`, starts setting) goes through `element` or `detail`, both `textContent`; no attribute, URL, `href`, or `src` takes a supplied value; button labels are fixed text; the refusal reasons a runner can send are a closed list (`ts/src/core/runner-messages.ts:10-23`).
  A cheap addition: one page test whose task title holds `<img src=x onerror=alert(1)>` and which finds that text verbatim in the brief's `lines()`.
- `page.js` at 411 lines with the check on `.ts` only: not sound as left; I-3.
- Real `Timers` in `main.ts`: sound (core may not call `setTimeout`); W's daemon entry is in the same file and should use that constant rather than a third copy.
- 404 without runners: acceptable, sentence wrong; m-6.
- `endReason` from an optional field: not sound as built; m-2.
- `isFolder` left to W: sound, the move needs `src/runner` changes and is recorded.
- `perMessageDeflate: false`: sound; the mutation removing it fails `serve.test.ts` "socket_handlers_reach_bun_serve_and_a_bun_socket_becomes_a_link".
- Failing-first by disabling and mutation (`agent-launch`, `runner-wiring`): sound, rerun here.
  Removing the live-placement check alone fails one test (`a_session_lodge_did_not_launch_starts_no_session`); removing the whole agent check fails two (that one and `a_project_token_starts_no_session`); `a_session_whose_run_has_ended_starts_no_session` is answered 401 by `authenticate` (revoked token), so it tests step 2's revocation, not O's check.
  Removing the `sessionEnded` call fails `ending_a_session_by_its_hook_stops_the_sessions_it_launched`; calling it before `runs.end` fails three tests (the end then answers 409).
  `runner-wiring`'s first test is sound; its second pins the behaviour m-1 would change, waits with five `flush()` calls, and depends on `START_MS` and `SILENCE_MS` both being 90 s (the `advance(1)`, pong, `advance(89_999)` steps); a flush-until loop on the observed thread and a comment naming the two constants would make it less brittle.
- Wiring: `serverCommand` builds `runnerSocket` only when `runners` is set; the mutation passing `undefined` fails both socket tests in `setup.test.ts`.
  The stop order (links closed with 1001, then `stop(true)`) is H2's, accepted by the coordinator with its cost (in-flight HTTP requests cut at shutdown); O makes it the production path, since `main.ts` always builds runners.
  Whether the process exits after the signal depends on Bun calling each socket's `close` handler under `stop(true)`, which cancels the hub's per-link `every` (`ts/src/api/runner-hub.ts:76-80`); no test can show that without a socket, so it belongs in the coordinator's real-binary check: SIGTERM with a runner linked, and the process gone within a second.
- `session-end` calling `dispatch.sessionEnded`: another session cannot end a tree not its own (`runs.ts:76-77` refuses a session token naming another session, before `sessionEnded`); a project token can, which is I-1.

## For the author

- Whether a project token may end a session's record at all (step 2 lets it end any run; I-1 fixes only the part O added).
  Ending a run revokes its token and is a denial of service against that session even without signals; refusing project tokens on runs lodge launched is the narrow version, refusing on every run not its own the wide one.
- Whether a lost start's late replies are dropped (m-1); the coordinator leans to dropping, and so do I.

## Also seen

- `dispatch.stop` has an agent branch ("session … stops only the sessions below it", `ts/src/app/dispatch.ts:141-145`) that no operation reaches, since `session-stop` is person-only (`ts/src/api/runner-operations.ts:10`); call 21 says a session above may stop one below; either a session-token `session-stop` belongs to T or W, or the branch is dead.
- A person's launch with `seen` above the task's last event is accepted (probe: `Number.MAX_SAFE_INTEGER` started a session), `ts/src/app/dispatch-launch.ts:51`; the guard protects her from stale reads only, so this matters only for a page bug, but `seen > lastEvent` could answer "read it again" too.
- A session launching with another task's artefact as `subject` gets 403 from the thread rules after a run was recorded and ended (probe: "session r-999999 writes threads only about its task …", naming the new session, not the asking one); the refusal could come from `checkedRequest` before a run exists.
- The plan listed additions to `tests/api/operation-cases.ts` and an e2e `sessions-page.test.ts`; neither was made. The machine token is refused on the new operations by construction (`ts/src/api/auth.ts:23-27` runs before any operation, person operations included), and the page test replaces the e2e file, so neither gap is a hole; the report could say so.
- Test time: the four new files run 0.44 to 0.60 s each alone (Bun's own count), under the 1-second bar.
  `agent-launch.test.ts` builds a full launched world (database, sign-in, runner, launch) for each of the eight `test.each` field cases, though the refusal happens in `Args.known` before anything is read; one shared world for the eight would save most of that file's time.
- The report's "Calls made" gives `page.js` 402 lines; it has 411 at aa5c795.
- `sessions()` on the page fetches `projects` again although `refresh()` fetches it later for held items; one call could feed both.
