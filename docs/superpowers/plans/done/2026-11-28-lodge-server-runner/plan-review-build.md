# Review of the step 4 plan draft: as a build against the code

Plan: `2026-11-28-lodge-server-runner.md` (cited `plan:N`).
Code: `server-tasks` at 9a61ef0, slice worktrees `server-tasks-a` 6624aee, `-t` fe60f64, `-w` 4bf5a07.
Model: Opus 5.5.
Wave 0 was tried in a scratch copy of `ts/` (bun 1.3.14): the result is under W0-1.

## Blocking

### H1-1 · Blocking · H1 (wave 2) · the `start` waiting item has no storage, no kind, no files, and no way to dismiss it

Call 9 (plan:109-111) and H1 (plan:580) "add a `start` waiting item", and `Launched` answers `{ kind: "waiting"; item: string }` (plan:573).
The waiting list stores nothing. It is computed at read time from held rows, derived confirmations, and threads (`server-tasks-w` `src/app/waiting-across.ts:136-149`), and `WaitingItem` is a closed union of three kinds with a `key()` switch over them (`waiting-across.ts:40-43`, `:153-162`).
That is a shared switch, and E (step 2, wave 3) extends it too.
H1's file list (plan:539) has none of `waiting-across.ts`, no event or table for a pending start, and no operation that dismisses one ("the person answers it by launching again or dismissing it", plan:110).
Fix: give H1 an event `run-start-waiting` (and `run-start-dismissed`) in `placements.ts`, a projection row, a fourth `WaitingKind.START` with its `key` case in `waiting-across.ts`, and a person-only `session-start-dismiss {project, item}` in H2, all named in the file lists.
Also say what `item` is (the event's seq, or an ID with a prefix of its own).

### H2-1 · Blocking · H2 (wave 2) · the `listen` change and the hub's wiring reach files H2 does not list

H2 changes `listen` to take `(request, server)`, return `Response | undefined`, and take a `websocket` handler (plan:606-611).
`listen` is called through `ServerIo.listen` (`src/api/setup.ts:12-16`) from `serverCommand` (`setup.ts:129`, `io.listen(handler(options), …)`) and is implemented in `src/main.ts:38-49`.
`handler` has the old type (`src/api/http.ts:21`) and refuses every non-POST under `/api/v1/` (`http.ts:44`), so a GET upgrade at `/api/v1/runner` never reaches `upgradeRunner` unless something routes it first.
`session-launch` (H2's Done, plan:619) needs `dispatch`'s deps and the hub inside the operation, which means new `ApiOptions` fields (`src/api/options.ts:19-28`) that every builder of `ApiOptions` must then fill: `src/main.ts`, `tests/api/world.ts`, and `tests/e2e/server.ts` (A did the same for `tasks`, `server-tasks-a` diff of those three files).
H2's files (plan:587) are none of `setup.ts`, `http.ts`, `options.ts`, `main.ts`, `world.ts`, or `e2e/server.ts`, so the slice cannot type-check within its list, and W (wave 4) is the only slice that edits `main.ts`.
Fix: add those six files to H2, with one sentence each: `fetch` tries `upgradeRunner` before `handler`; `ApiOptions` gains `runners?: { hub; dispatch: DispatchDeps }`, optional so `world.ts` and the e2e server change only where a test needs it; `main.ts` builds the hub in `open`.
H2 then wires the real `dispatch` once H1 merges, so either H2 waits for H1 (H1 then H2 in wave 2, not in parallel) or the wave 2 merge does the wiring, written as a merge task.

## Important

### W0-1 · Important · wave 0 · the rule edits as written do not pass, and the Done check cannot fail

Tried in a scratch copy: the table edit, the `#runner` import, and an empty `src/runner/index.ts` pass knip, depcruise, tsc, and Biome, but `tests/structure/table.test.ts` `package_edges_match_ruling` fails (224 pass, 1 fail), because it pins the table literally (`table.test.ts:5-14`).
An empty front door is what passes: with `export const x = 1;` in it, knip fails on an unused export.
The rules in `calls.ts` are per package, not per file: spawning `pkg !== "git"` (`calls.ts:160`), file reading `pkg !== "git" && pkg !== "cli"` (`:162`), file writing `pkg !== "git"` (`:192-201`).
Allowing one module needs a path condition (`path === "src/runner/spawn.ts"`), and the depcruise `pathNot`s need the same form (`.dependency-cruiser.cjs:78`, `:90`: `^src/(?:git/|runner/spawn\.ts$)` and `^src/(?:git/|cli/|runner/config-file\.ts$)`).
`Bun.Terminal` is refused nowhere today outside `core` and `app` (there only as `Bun`, `calls.ts:21`), so confining it is a new rule covering `new Bun.Terminal` and the `terminal` option of `Bun.spawn`, not an allowance.
The Done check (plan:339), `node:child_process` in `daemon.ts` refused, already holds before wave 0 (`.dependency-cruiser.cjs:76-80`), so it shows nothing about the new allowance.
Fix: wave 0 lists `table.test.ts`; writes the rules test-first as plant tests beside the existing ones (`calls.test.ts:132-170`, `:194-209`, `imports.test.ts:76-79`, `:103-123`), each with one refused case (`src/runner/daemon.ts`) and one allowed case (`src/runner/spawn.ts`, `src/runner/config-file.ts`); adds `#runner` and `src/runner/index.ts` to `confinedTree` (`imports.test.ts:103-117`); and says the front door stays empty until wave 1.

### W0-2 · Important · L (wave 1) · the fake agents fail knip, and `bun` may not be on `PATH`

`tests/fixtures/fake-claude.ts` and `fake-codex.ts` are run, not imported. knip's entries are `tests/**/*.test.ts`, `scripts/*.ts`, and `src/main.ts`, while its project is `tests/**/*.ts` (`knip.json:2-3`), so an unimported fixture is an unused file and knip fails L and X.
Section 6 runs them as `["bun", "<path>"]` (plan:284). Here `which bun` finds nothing: bun is in a tools folder outside `PATH`, and `tests/e2e/binary.test.ts:11` uses `process.execPath`.
Fix: wave 0 adds `"tests/fixtures/*.ts"` to knip's `entry` (a rule file, so the coordinator's); the plan says `[process.execPath, path]`.

### L-1 · Important · L, C1 (waves 1, 5) · the pseudo-terminal keeps the test process alive, and its output is not lines

Tried with bun 1.3.14: `Bun.spawn([execPath, "-e", "console.log(process.stdout.isTTY)"], { terminal: { data } })` gives `isTTY` true, so K1's premise holds at runtime.
The output arrives as `"\u001b[0m\u001b[33mtrue\u001b[0m …\r\n"`.
`p.stdout` is `null`, and the parent process did not exit after the child did: it ran until stopped, because the terminal was never closed (`bun.d.ts:8029-8064` shows `proc.terminal.close()` in its example).
Fix, as sentences in L and C1: `spawn.ts`'s `terminal()` closes the terminal once `exited` settles and on `stop()`; `lines()` splits on `\r\n` and `\n` and strips ANSI CSI and OSC sequences before C1 matches `View:` or the trust question; C1's real `Bun.Terminal` test closes it in a `finally`.

### L-2 · Important · L (wave 1) · process groups, the 10-second kill, and children left behind by tests

`stop()` sends "SIGTERM to the process group" (plan:458, call 16). A Bun child gets its own group only with `detached: true` (setsid, `bun.d.ts:7671-7684`), which the plan does not name, and then `process.kill(-pid, …)` is how the group is signalled.
The SIGKILL after 10 seconds is a real timer inside `bunSpawner`, so the test "stop ends the fake within the injected timeout" (plan:493) has nothing to inject into.
No slice says that a test which spawns a fake kills it afterwards.
A detached fake outlives a failed test, and a test that waits on a fake on a loaded machine hits bun's default 5-second timeout (`bunfig.toml` sets none; step 2 already has `challenge-limit.test.ts` timing out under load, step2 plan line 15).
Fix: `Spawner` gets `detached: true` and an injected `after(ms, run)` for the kill delay; every test spawning a fake ends it in `afterEach` (or a helper that tracks the PIDs); fakes exit by themselves when their standard input closes; the fakes' own waits are capped well below 5 seconds.

### L-3 · Important · L, D (waves 1, 2) · framing, back-pressure, and a child exiting mid-message are not specified

`Child.lines()` over standard output (plan:456) has to handle a line split across chunks, one line of more than 256 KiB (a final `result` can be large; the reply cap is call 14's), and a last line with no newline when the child exits.
`write()` after the child has exited must not throw: Bun's `FileSink` write to a closed pipe rejects.
A `say` while a turn is still running has to be queued, or two messages interleave on standard input.
None of these has a test.
Fix: add to L's tests: a reply split across two chunks; a 300 KiB line; an exit with half a line (dropped, never a crash); `write` after exit ignored and logged by kind only; two `say`s during one turn answered in order.
D: `exited` is sent once, after the last `reply`.

### H1-2 · Important · H1, T (waves 2, 3) · event names and `heads.rev`

`session-placed` and `session-relayed` (plan:555-556) break step 2's call 12, which keeps `session-*` for the browser sign-in (`src/store/account-events.ts:18`, `:33`) and names agent sessions `run-*`.
More seriously, every event kind outside the work-item list moves `heads.rev` (`server-tasks-a` `src/store/events.ts:108-109`). One `relayed` event per message would then reject concurrent record publishes, which is the trap of step 2's call 9.
H1 lists only "one line in `events.ts` (`rebuild`)" (plan:539).
Fix: name them `run-placed` and `run-relayed`; H1 joins `WORK_ITEM_EVENTS` (`server-tasks-a` `events.ts:41-43`) with an `applyPlacementEvent` in a module of its own, adds `placements` to `rebuild`'s delete list (`events.ts:111-126`), and adds a test that a relay between a record read and its publish does not reject the publish (the `tests/store/task-seams.test.ts` pattern in `-a`).

### S2-1 · Important · H1, T, C2 · S2-6 is wrong: a session's role is not its session ID

Step 2's call 11: "The agent actor gains the session: `agent(role, session: { id: string; task: string } | null)`; `actorText` is unchanged, and the session ID is in the event body" (step2:77).
The plan opens the thread and posts replies "role the session ID" (plan:69, :130, :673).
Fix: S2-6 says the session's messages are written with `agent(tokenRole, { id: session, task })`, the actor B builds. T and H1 build that actor; nothing reads `r-` as a role.

### S2-2 · Important · C2 (wave 5) · `cloud-identity.ts` duplicates step 2's own check, and C2 changes a wire step 2 fixed

Step 2's call 10 already accepts "a project token naming a live session of that project" (step2:76) and B tests it (step2:103).
C2's `cloudSession` (plan:713-717) is a second check of the same thing in `api/operations.ts`.
The hook's `Report` requires `session: string` on every kind (`src/hook/report.ts:3-11`), and the wire `session-usage { session, claudeSession, … }` is fixed (step2:87). A report "with no `LODGE_SESSION`" mapped by `claudeSession` (plan:717) therefore needs a new payload shape on both sides, plus `lastMessage`, which no payload carries.
Fix: C2 narrows B's check rather than adding one (the session must also be a cloud placement and the call's task its task); C2 names the wire change, a `session-reply { claudeSession, text }` or a nullable `session` with `claudeSession`, in `app`, where B moved the payload types (step2:99), and F's sender (`main.ts`).

### S2-3 · Important · S2-1, S2-2, S2-7, S2-8 · smaller assumption mismatches

- S2-1: `Task` is at `server-tasks-a` `src/core/tasks.ts:17-30`, not `:7-19`, and `ProjectTasks.show` answers `{ task, children }` (`app/tasks.ts:57-61`), not a `Task`.
- S2-2: B's start is reachable by "the person or a project token" (step2:74). A cloud start mints a live token that H1 "drops unread" (plan:580), and that token stays live until the session ends.
  Ask B for a start without a token (`token: false`), or have H1 revoke it at once.
- S2-7: see H1-1. The list is computed, so it is not a union a source can be added to.
- S2-8: an answer is read by `messages` after an event-sequence cursor (step2:126). T's `upTo` (plan:369, :667) should be stated as that same event seq, not a position in the thread, so `relayed` and `messages` agree.

### T-1 · Important · T (wave 3), K3 · the person cannot write in the thread, so the local path has no human input

T relays "each person's message in the session's thread" (call 14).
In step 2, "from the page nothing is typed in this plan", and a person answers "through an agent's `lodge reply` in their words, held for their approval on the page" (step2 call 16, :84). The command has no person credential (step2:140).
So K3's "one message from her in the thread reaches the session" (plan:304) has no route except an agent writing it and her approving the held message.
The one write path is `writeMessage` (`server-tasks-t` `src/app/threads.ts:116`, `:195-206`), which also writes approved held messages. That file is 273 lines, so a relay port wired there is close to the 300-line limit.
Fix: T hooks one port call (`afterWrite(thread, seq)`, in `Wiring`) into `writeMessage` after the publish succeeds, and moves anything else out to stay under 300. The plan says K3's message is an agent's held reply that she approves, or it adds a reply form to the minimal page in T (one more of plan:7's "small forms").

### M-1 · Important · M (wave 1) · a rate limit that does not exist, a public route in the wrong file, and `events.ts` missing

"The same rate limit as setup (`challenge-limit.test.ts` is the pattern)" (plan:440): there is no rate limit on setup codes. `challenge-limit.test.ts` tests that only the newest 1000 challenges are kept (`src/api/passkeys.ts:50-62`). A 20-character base32 code is about 100 bits and needs none.
Public operations are listed in `passkeys.ts:17-24` and dispatched through `ceremony` (`http.ts:59-64`); anything else without a bearer token or a cookie is refused at `http.ts:51-56`. "One line in `http.ts`" (plan:412) is therefore either a `passkeys.ts` edit or a branch before `http.ts:51`.
The person-only cases are a switch in `personOperation` (`src/api/person.ts:111-171`), so three operations are more than "one line (operation names)".
The machine tables join `rebuild`'s delete list (`src/store/events.ts:113-121`), which is not in M's files.
Fix: drop the rate-limit sentence (or name a limit and its module). Add `passkeys.ts` or the `http.ts` branch, `store/events.ts`, and the pin in `tests/store/database.test.ts` (as A did) to M. Route the three person cases through one `machineOperation` call, as A did with `isTaskOperation` (`server-tasks-a` `src/api/operations.ts:93`).

### R-1 · Important · R, W, C2 · `lodge runner` sits outside the grammar, and the help constraint cannot be met as written

Plan:318 requires every new command in the grammar and in `help-lists-every-command.test.ts`.
`lodge runner` is dispatched in `main.ts` before `cli`'s `run` (plan:498), as `lodge server` is (`src/main.ts:33-35`). `server` is not in `TOP_HELP` (`src/cli/grammar-data.ts:4-5`) or in `COMMANDS` (`tests/e2e/help-lists-every-command.test.ts:6-23`), and `every_command_has_help` runs through `cli`.
`TOP_HELP` is one line, the step 2 trap.
Fix: say either that `runner` follows `server` (not in `lodge --help`, its own `lodge runner --help` from `runner/command.ts`, an e2e test of that), or that the coordinator adds the `runner` line to `TOP_HELP` by hand at the wave 1 merge and `COMMANDS` gains it. In both cases, C2's `cloud-setup` is a verb of `runner/command.ts`.

### R-2 · Important · R (wave 1) · `add-project` needs a file check that only `config-file.ts` may make

"`add-project` adds a folder after checking it exists" (plan:531) needs `node:fs`, which W0 allows in `config-file.ts` alone, and `config-file.ts` produces only `readConfig` and `writeConfig` (plan:516-517).
`readConfig`'s mode check is `statSync`, and `writeConfig` needs `mkdirSync` for `~/.config/lodge` (in the `writes` set, `calls.ts:52-71`) and a rename: all in `config-file.ts`.
Fix: `config-file.ts` also exports `isFolder(path)` (or `main` passes `#git`'s `isFolder`, which already exists, `src/main.ts:12`), and the plan names `mkdirSync` with mode 0700.

### D-1 · Important · H2, D, T, C1 (waves 2 to 5) · `Timers` declared twice, and the two hot files grow past 300 lines

`Timers` is declared in `api/runner-hub.ts` (plan:598) and again "same shape, declared in runner" (plan:638): two declarations of one port.
`api/runner-hub.ts` takes H2's hub and then T's `reply` and `relayed` handling; `runner/daemon.ts` takes D's daemon and then C1's cloud kind. Each is the likeliest file to pass 300 lines in a later wave, where splitting it touches the earlier slice's tests.
Fix: P declares `Timers` in `core/runner-messages.ts`, beside `Link` (types only, so `core` stays pure). The plan names the split now: `runner/daemon.ts` (link and protocol) plus `runner/sessions.ts` (the live-session table, local and cloud), and `api/runner-hub.ts` plus `api/runner-relay.ts` for T.

## Minor

### N-1 · Minor · wave 0 · the `"sh"`, `"bash"`, `"-c"` literal rule refuses little

The literal rule refuses `["sh", "-c", x]` but not `["/bin/sh", …]`, `` `${"s"}h` ``, or `[cfg.shell, …]`.
What section 5 rests on is that no frame field reaches `argv` (call 12), and that is better shown by L's and C1's recorded argument lists.
Fix: keep the rule, but call it a tripwire rather than a guarantee in section 5.

### N-2 · Minor · R (wave 1) · `RunnerIo.serve` is required before W exists

`RunnerIo.serve: (config) => Promise<number>` with "slice W supplies it" (plan:527) makes R's `main.ts` pass a stub, which W then replaces.
Fix: W adds the field and its `serve` verb.

### N-3 · Minor · M, H1 · migration pins

Each slice that adds a migration also sets `user_version` in `tests/store/database.test.ts:47`, `:57` (A changed 3 to 4). Say it in M and H1, and say that the coordinator settles the final count at each merge.

### N-4 · Minor · L, R (wave 1) · both edit `runner/index.ts`

L's exports are read by its tests only through `#runner` (the front-door rule for tests, `.dependency-cruiser.cjs:33-38`), so L edits `index.ts` too, which its file list omits; the merge is a union with R.

### N-5 · Minor · W (wave 4) · the "loopback test" is not a socket test

It joins the hub and the daemon through `linkPair` (plan:684), so `upgradeRunner` and `websocket-link.ts` are never exercised together; only K2 does that.
Name it `runner-in-process.test.ts`, and say that K2 is the only check of the header arriving.

### N-6 · Minor · H2 · Bun's WebSocket send back-pressure

`ServerWebSocket.send` returns -1 (dropped) or 0 (queued under back-pressure). With `start` frames up to 1 MiB, the hub's `Link.send` should treat -1 as a closed link (answer `lost`) rather than wait for `started`.
One test with a fake socket returning -1 covers it.

### N-7 · Minor · D · `FolderSettings` over `readSettings`

`readSettings` throws `CliError` (`src/cli/settings.ts:79-85`) and `serverOf` throws on a missing server (`:118-119`). The adapter `main` passes must catch both and answer `null`, or a bad `.lodge.toml` crashes the daemon instead of giving `folder-mismatch`.
State it in W, where the adapter is built.

## The author's ruling of 2026-11-28 on F-4 and F-5

Her words: "Yes unattended starts are fine, task-coordinators may start buid or plan or other sessions for example or a coordinator a task-coordinator and so on. Could be rule based who is allowed to start what."
F-4 stands as recommended. Call 7, F-5, and section 5's "it cannot start sessions" (plan:269) are overturned.

What this changes, by slice and interface:

- **Step 2, slice B (not yet built).** Call 10 says a session token "cannot start sessions or issue tokens" (step2:75). B builds that refusal, so the step 2 plan needs the sentence changed before B is briefed, or step 4 has to undo a tested refusal.
  Recommended: B refuses session starts by a session token through one `mayStart(actor, task, agent)` in `app`, which answers "the person only" in step 2. Step 4 then widens that function and adds no second check.
- **H1 `dispatch`.** `LaunchRequest.actor` (plan:569) becomes authority, not only a record. `dispatch` calls `mayStart` first, and `DispatchDeps` gains it.
  Call 8 changes too: the runner's person must still be the task's assignee (s-nj99c5), but the starter may now be a session. The test list gains "a session starts on a child task of its own task" and "a session is refused on another task".
- **H2.** `session-launch` moves from person-only (`person.ts`) to an operation an agent may call (`operations.ts`), still refusing a cross-origin cookie request. "`session-launch` refuses an agent token" (plan:618) becomes "refuses an actor `mayStart` refuses".
- **The session token's reach (S2-3).** In step 2 a session token may call status, heartbeat, steps, usage, ask, messages, and work-item writes on its own task (step2:75). It now also calls `session-launch` within what `mayStart` allows.
- **Cloud sessions (C2, call 20).** A cloud session holds the shared project token, and call 20 makes its session ID "attribution, not a privilege": any cloud session of the environment can claim another's ID (plan:268).
  A rule such as "a task-coordinator session may start builders" therefore cannot be enforced for cloud sessions; it would let every cloud session start processes on her machine, which is the risk call 7 named (plan:103).
  Recommended: in step 4 a project token never satisfies `mayStart`, and only a local session's own token does (it is per session, S2-3). Cloud sessions starting sessions waits for a per-session credential, which call 20's cost line already prices.
- **Section 5.** The compromised-server bound "no auto-start after reconnect" holds. Add: a prompt-injected local session can now start sessions within the rules, so the session limit (call 25) and `mayStart`'s default bound a chain of starts. One more limit is needed: a cap on starts per session (or on depth), so a looping coordinator cannot fill the machine.
- **Call 9** (no start when a runner comes online) loses part of its reason ("nobody is watching", plan:110), since she accepts unattended starts. It is not overturned by her words. Flag it to her rather than change it.

Where the rule table belongs:
The roles in her example (coordinator, task-coordinator, build, plan) are not in the code: a task has a free-text `step` and no role (step2 call 3), and a session's agent is `claude-code`, `codex`, or `cloud` (plan:351).
Step 5 is "workflow as data", with s-hmj4mc (when lodge starts a session by itself) and s-mrnqdh (where a step's session runs) already assigned to it (plan:52), and its workflow document is where steps and roles get names.
A rule table keyed on roles written in step 4 would invent the role vocabulary step 5 then has to adopt or replace.
Recommended: step 4 builds the enforcement point and a fixed rule, and step 5's workflow document holds the table.
The enforcement point is `mayStart` in `app`, called by `dispatch`, with the decision recorded on the `run-placed` event (who started it).
The fixed rule: the person may start anything; a local session's token may start sessions on its own task or a child of it (step 2's `ownTask`, step2:78); a project token may not.
Step 5 replaces the function's body with a lookup in the workflow document, and the API, events, and tests stay as they are.
Cost if wrong: if she wants her coordinator-starts-task-coordinator chains before step 5, the `ownTask` rule already covers a coordinator whose task is the parent plan. Starting across unrelated tasks waits until step 5.
