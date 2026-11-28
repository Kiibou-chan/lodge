Counts: Blocker 0, Important 3, Minor 11.

# Step 4, wave 3, slice D: security review of the daemon

Reviewer: Claude Opus 5.5 (security review, one agent, no subagents).
Branch `server-runner-d` at 022f15c, diff `git diff a81692f..HEAD` (the dispatch's correction of the base).
Read: the repository's `CLAUDE.md`, the plan's sections 3, 5, 6, 7, and D, the common briefs of waves 2 and 3 (kept outside the repository), `merge-w2-report.md`, the builder's report, the whole diff, and the code it calls (`core/runner-messages.ts`, `core/runner-proof.ts`, `runner/local-agent.ts`, `runner/agent-claude.ts`, `runner/spawn.ts`, `runner/config.ts`), plus H2's `api/runner-close.ts` and X's `agent-codex.ts` on their branches for the joins.
Probes ran in a detached scratch worktree of 022f15c (`.claude/worktrees/review-s4-d` of the main clone), each test file alone under `timeout`, `systemd-run --user --scope -p MemoryMax=2G`, and `nice`; the worktree is removed.
The server is assumed hostile throughout (plan section 5, "If the server is compromised").

## What holds

- No start can name a project, folder, agent, executable, mode, or environment the config does not allow.
  The `Start` frame has no folder, executable, argument, or environment field, and the strict parser refuses any extra field (`core/runner-messages.ts:228-229`); the project is looked up with `Object.hasOwn` (`runner/folders.ts:65`), the agent with `Object.hasOwn` on `MODES`, `config.agents`, and `deps.local` (`runner/start.ts:328`, `:332`), the mode must equal the config's (`start.ts:408`), Codex `workspace-write` is withheld (`start.ts:318-320`, `:330`), and the executable, folder, `configFolder`, and `claudeFolder` come from the config and the runner's own `HOME` (`start.ts:354-366`).
- Every answer to the server is a `Refusal` code; no config detail, error text, or parser text reaches the server (`daemon.ts:127-130`, `:197-203`).
- Nothing is sent before the server's proof: in state `challenge` any frame other than a right `challenge` closes the link (4002 or 4003) and `hello`, and with it `kR`, is sent only after `sameText` passes (`daemon.ts:205-221`); a `start` before `welcome` closes (4003, `daemon.ts:229-230`); a reused or absent nonce closes (`daemon.ts:238-245`).
- Log lines carry checked IDs, a project name matching `PROJECT_NAME`, a mode from `MODES`, the folder through `oneLine`, and error names only; the session token, brief, message, and reply are in no log line or sent frame after `hello` (`log.ts`, tested by `the_log_of_a_full_run_holds_neither_token_runner_key_nor_brief`).
- The parser's `why` text, including a server-supplied unknown field name, is never logged or sent by the daemon: it reaches only `refusedStart`'s prefix tests (`daemon.ts:226`, `:197-203`, `:51-67`); see m-5 for what it can still steer.
- No test sleeps: the daemon and back-off tests run on `FakeTimers`, `settle()` yields five `setImmediate` turns, and each of the eight files runs in 82 to 120 ms alone (measured here).

## Findings

### I-1 · One slow start holds every later start and `stopAll`, and the queue behind it has no bound

`runner/daemon.ts:182-188` appends every `start` to one promise chain, and `stopAll` awaits that chain before stopping anything (`daemon.ts:248-253`).
Nothing bounds a step of the chain: `deps.folders(folder)` has no timeout (`folders.ts:72`), and `CloudAgent.start` is awaited without one (`start.ts:388`); the 60 seconds of call 23 are a promise of C1's code, not enforced here.
Nothing bounds the chain's length either: each queued closure holds its whole `Start`, a brief of up to 1 MiB and its session token.

Concrete case (probe over `linkPair`, a `FolderSettings` whose first read never answers, 2000 `start` frames with distinct session IDs): no answer to any of the 2000 while the first hangs; `stopAll()` does not resolve while it hangs; after release the queue drains (1556 answered within 55 `settle()` rounds) and only then does `stopAll` resolve.
With a compromised server: one start whose folder check or cloud start is slow, then 2 MiB frames as fast as the link carries them, grows the runner's heap by about a MiB per frame for as long as the slow step lasts, and holds the session tokens of every queued start in memory meanwhile.
On shutdown, a hung `stopAll` never stops the live sessions; whether they then outlive the runner depends on how W runs it (a systemd user unit's default `KillMode=control-group` kills the cgroup at `TimeoutStopSec`; a runner started by hand in a terminal leaves its `detached: true` groups running, with their tokens live until the server ends them); not run here.

Answer to the dispatch's question: yes, "starts are decided one at a time in one chain" (call 7) is a denial of service by one slow start, of every other start on the machine and of `stopAll`.
Smallest fix, three lines of behaviour in `daemon.ts` and `start.ts`:
1. Count starts waiting in the chain; in `act`, refuse a `start` at once with `limit` when that count is at least `config.limit + 4` (or any small constant), so the queue holds at most a few frames.
2. Run a cloud start's `CloudAgent.start` outside the chain: the chain decides (checks and folder pick) and returns, the cloud call runs on its own with at most one in flight (a second refused `busy`) and a `timers.after` of 70 seconds that answers `no-cloud-id`; a cloud start holds no folder and no limit slot, so nothing in the chain depends on its outcome.
3. In `stopAll`, stop the live sessions first, then await the chain, then stop whatever it started; or race the chain with a `timers.after`.
Tests: the probe above as a test (a hung folder read, N + 1 starts, the last refused `limit` at once; `stopAll` resolves while the read hangs).

### I-2 · A `say` flood is buffered without bound and answered `relayed` at once

`daemon.ts:157-168` hands every `say` with a rising `upTo` to `agent.say`, and Claude Code's agent pushes it onto `waiting` while a turn runs (`agent-claude.ts:139`), with no count or byte bound; `say` resolves at once, so the daemon answers `relayed` for each.
Concrete case (probe): one live session, 200 `say` frames of 1 MiB each with `upTo` 1 to 200 during the first turn: 200 `relayed` frames sent, 1 line written to the child, heap at 223 MiB in the test process.
A compromised server sends 2 MiB `say` frames for as long as it likes and the runner's memory grows until the machine swaps or the kernel kills something; for Codex (X, `agent-codex.ts` on `server-runner-x`), each queued `say` later becomes its own `codex exec resume` process, one after another, each spending usage.
Fix: a per-session budget in the daemon of `say` bytes delivered since the session's last reply (reset when `replies()` yields), for example 4 MiB; a `say` over it is dropped without `relayed` and logged once per session, so the server resends it later (delivery stays at least once, call 20).
Test: two `say`s whose sum is over the budget during one turn; the second gets no `relayed` and is not written; after a reply, a resend at the same position is delivered.

### I-3 · Junk frames log one line each, so a flood can push the start lines out of the log

After the handshake, each malformed frame logs "dropped a malformed frame" (`daemon.ts:201`), each `say` for an unknown session or at an old position logs a line (`daemon.ts:160-163`), each `stop` for an unknown session one (`daemon.ts:192`), and each other frame one (`daemon.ts:195`), with no rate limit.
Section 5 makes the start log her record after a compromise ("revoke the machine, and read the start log"; call 27).
Concrete case: a compromised server sends 10 000 frames of `{"type":"x"}`, then a `start`.
If W writes the log to the journal, journald's default rate limit (`RateLimitIntervalSec=30s`, `RateLimitBurst=10000` per unit, my recollection of the defaults, not checked on this machine) drops the rest of that interval's lines, the start line among them; written to a file, the flood fills the disk at one line per frame instead.
Fix: count dropped frames by kind and log one summary line at most once a minute (on `deps.timers`); start, refusal, and end lines stay one per event, already bounded once I-1's queue cap is in.
Or close the link after, say, 100 dropped frames in a minute, as H2's server side does with its flood close (`api/runner-close.ts:27` on `server-runner-h2`).
Test: 1000 junk frames log at most a handful of lines, and a following start still logs its start line.

### m-1 · A cloud start whose `started` cannot be sent is not logged as such

`daemon.ts:148` returns for `live === null` before the `!sent` branch at `:152-155`, so a cloud session started on the cloud while the link changed logs only its start line (probe: `["connected","link closed: a newer link","start r-aaaaaa … agent cloud mode none …"]`), with nothing saying the server never heard of it.
The server answers `lost` after 90 seconds and the cloud session runs on, unrecorded, with no stop (feas:15); her only trace is that start line.
Fix: move the `!sent` log above the `live === null` return, with "cloud session started, server not told" for the cloud case.

### m-2 · A newer link replaces the proven one before it proves itself, and W cannot tell when a link is proven

`daemon.ts:242` closes the current link as soon as `connect` is called, before the new link's `challenge` is checked (probe: a proven link closed 4003 "a newer link" by a second link that then failed its proof with 4002).
`Daemon` exposes no readiness, so W can reset the back-off (`backoff.ts:119`) only on the socket's open, not on `welcome`; a squatter on the server's loopback port (section 5's "another user of the machine", or any endpoint answering with a wrong proof) then keeps the runner reconnecting every second with a log line each time.
Fix: replace `current` on `welcome`, not on `connect`; and give W a signal, for example `connect(link, { ready: () => retry.reset() })`, so the back-off resets only on a proven link.

### m-3 · `relayed` is sent for a `say` the session never received

`sessions.ts:44-48` records the position before `agent.say` runs (`daemon.ts:162-167`), and after the child's exit Claude Code's `say` writes to the dead child, which logs "write after exit ignored" (`agent-claude.ts:138`, `spawn.ts:254`) and resolves.
Concrete case (probe): a session's child exits, a `say` arrives during the 1-second drain: the daemon sends `relayed` with `upTo 1`, the message went to the child's late writes, never read, and the server's position moves past her message, which is lost without a trace.
Fix: mark a `LiveSession` as ending when `agent.exited` resolves and drop a `say` for it without `relayed`; record the position in the `.then` after `say` resolves, not before.

### m-4 · `void` promises without a catch would end the runner

`daemon.ts:151`, `:154`, `:165-167`, `:179`, and `:193` discard promises with no `catch`.
Bun 1.3.14 exits with code 1 on an unhandled rejection (checked: `bun -e 'void Promise.reject(new Error("x")).then(()=>{})'` printed the error and exited 1).
Today's agents never reject (`agent-claude.ts:137-150`; X's `agent-codex.ts` catches in `say`), so this is latent: an `AgentSession` whose `say` or `stop` rejects ends the runner without `stopAll`, leaving its detached sessions running.
Fix: `.catch((error) => log(\`… failed: ${name}\`))` on each.

### m-5 · The refusal code is read from the parser's free text, which can start with a server-supplied field name

`refusedStart` (`daemon.ts:62-66`) picks `depth` by `why.startsWith("depth:")` and drops the frame when `why.startsWith("frame:")`; for an unknown field the parser's `why` is `${field}: unknown field` with the field name verbatim (`runner-messages.ts:229`).
Concrete case (probe): a `start` with an extra field named `"depth: hostile\n\u001b[2J"` is answered `refused … reason depth`; one with an extra field `"frame: x"` gets no refusal at all and is only logged as dropped.
Where the text goes, answering the dispatch: in the daemon nowhere beyond these prefix tests (it is in no log line and no frame); it can carry up to 2 MiB of any text, control characters included, so any later caller that logs `why` logs that; H2 already strips the name (`frameRefused`, `api/runner-close.ts:33-35` on `server-runner-h2`).
Fix in `core`: `Parsed`'s refusal carries `{ field, problem }` (or the unknown-field `why` says `unknown field` without the name), and `refusedStart` reads `field === "depth"`; then H2's string test goes too.

### m-6 · Two of call 12's guarantees have no test

Mutations run here, each against the four daemon test files (51 tests): removing the drain timer (`daemon.ts:117`, `const cancel = () => {}`) leaves 51 passing, and removing the stop of a session whose `started` could not be sent (`daemon.ts:154`) leaves 51 passing.
So neither "a grandchild holding standard output open cannot keep `exited` from being sent" (call 12 of the builder) nor "an agent spawned before the drop never runs on unattended" (plan call 12) is pinned.
Tests: a `MemoryChild` whose `lines()` stay open after `exit(0)`: after `timers.advance(999)` no `exited`, after one more millisecond exactly one; and a start whose `started` send answers false (`server.drop()` before the start is decided, with the link still current) leaves the child stopped.

### m-7 · Nothing pins that the session token is held only as long as needed

By reading, the token is reachable from the queued `Start` until its chain step ends and from `LocalStart` until `spawner.pipe` returns, and from nothing after (`Sessions` holds no token, `conversation` keeps only the prompt, `agent-claude.ts:113-152`); I-1 lengthens the first window without bound.
Two tests would pin it, both cheap:
1. Reachability: build the token inside the test from random bytes and keep only its SHA-256 (the spawner records `sha256(env.LODGE_TOKEN)`, not the value); after `started`, run `Bun.gc(true)`, take `Bun.generateHeapSnapshot("v8")`, and assert the token's hex is absent.
   Checked here that this works on Bun 1.3.14: a string held from a global is found in the `"v8"` snapshot and is gone after release and `Bun.gc(true)`; the default (JSC) snapshot holds no string contents and cannot be used.
2. Error texts: a spawner whose `pipe` throws `new Error(\`spawn with ${JSON.stringify(env)}\`)` and an agent throwing an error whose message holds the token: the log holds no token (today's test at `daemon-refusals.test.ts:67-81` checks only the reason).

### m-8 · `hello` offers Claude Code to a runner whose `HOME` no permission rule can carry

`available` (`start.ts:327-334`) checks only that `HOME` is absolute; `deniedTools` then throws a plain `Error` for a `HOME` holding white space, a comma, a quote, and the rest of `UNCARRIED` (`agent-claude.ts:77-99`), which `spawnRefusal` maps to `agent-off`.
Concrete case (probe, `HOME=/home/ex ample`): `hello` reports `{"claude-code":"default","codex":"read-only"}`, every Claude Code start is refused `agent-off`, and the log says only `spawn failed: Error`, so the sentence that says what to do ("rename the folder or check the rule by hand") is lost.
This breaks call 3's own claim that `hello` reports exactly what a start accepts.
Fix: `available` tries `deniedTools(configFolder, claudeFolder)` for `claude-code` and answers `agent-off` when it throws; and errors raised by the runner's own code (`absoluteRule`, `bunSpawner`'s folder check) are logged with their message, which holds paths from her config and no secret, while errors of unknown origin keep name-only.

### m-9 · Cloud starts have no bound on the runner (unrecorded call)

`start.ts:411` exempts cloud starts from the machine's limit, and a cloud start holds no folder (`start.ts:391`); nothing on the runner bounds how many a server may start, while section 5 lists "the session limit" among what bounds a compromised server.
Each cloud start uploads the folder and spends the subscription; with I-1's fix 2 (one in flight) the rate is bounded by the start's own seconds, not the count.
The builder's report does not list this as a call.
Fix: a count of cloud starts per hour in the daemon (refused `limit` above it), or record it as a call for the author (see "For the author").

### m-10 · A resent `say` at an old position is never acknowledged

`daemon.ts:162-163` drops a `say` at or below the delivered position without answering `relayed`.
When the first `relayed` was lost with a dropped link (call 11 drops frames while no link is up), the server resends the message on the next connect (call 20) and never hears it was delivered, so its relay position stays behind and it resends again on every reconnect until a later message moves it on.
Fix: answer `relayed` for a duplicate too (an idempotent acknowledgement), still without delivering it; `two_says_at_one_position_deliver_once_and_are_relayed_once` then expects two `relayed` frames for one delivery.

### m-11 · Close codes 4002 to 4004 mean different things on the two sides

D: 4002 wrong server proof, 4003 protocol, 4004 silent for 90 seconds (`daemon.ts:29-31`); H2: 4002 frame refused, 4003 unknown machine or key, 4004 replaced by another runner, 4008 silent (`api/runner-close.ts:9-28` on `server-runner-h2`).
Each side reads only the other's codes, so nothing breaks today, but W must act on the server's 4003 (stop retrying, register again) and 4001 (versions differ), and a log line naming "4003" means two things depending on who closed.
Fix at the merge: one table of close codes in `core` naming both directions, with distinct numbers.

## The builder's calls

1. `DaemonDeps.version`: sound.
2. `DaemonDeps` and `CloudAgent` in `start.ts`, re-exported: sound; no cycle, `#runner` names them as the plan does.
3. `hello` reports exactly what a start accepts: sound in intent; broken for a `HOME` no rule can carry (m-8).
4. Every local kind needs an absolute `HOME`: sound, since `LocalStart` needs both folders for both kinds.
5. A plain `Error` becomes `agent-off`, logged by name: sound as the code sent to the server; the name-only log loses the runner's own actionable sentences (m-8).
6. A second start of a live session is `malformed`: sound.
7. One chain for all starts: sound for the limit and the folder pick; unsound as it stands, because one slow step holds all starts and `stopAll` and the queue has no bound (I-1); C1 should not inherit it, so the fix belongs in D now.
8. Daemon close codes of its own: acceptable for this slice; they collide with H2's numbers (m-11), the merge's to fold.
9. Close a link silent for 90 seconds: sound, tested (`a_link_silent_for_ninety_seconds_is_closed`).
10. `backoff(timers)` for W: sound and tested on the injected timers; W needs a readiness signal to reset it correctly (m-2).
11. Replies and `exited` dropped while no link is up: acceptable per the plan's at-least-once relay; it makes m-10's lost acknowledgement reachable.
12. `exited` after the replies or 1 second after exit: sound; the 1-second fallback is untested (m-6).
13. Replies over 256 KiB replaced in the daemon: sound; a 256 KiB reply of control characters JSON-escapes to at most about 1.5 MiB, under the 2 MiB frame limit.
14. A `say` with a cloud ID dropped: sound until C1.
15. Starts refused `limit` after `stopAll` begins: sound; tested by mutation (removing the check fails one test).
16. `linkPair` in `tests/runner/link-pair.ts`: sound; it makes no folder, so `CLEANUPS` is untouched.
17. `runnerSpawner`: sound; the duplicate `isFolder` stays the merge report's open item.

## For the author

- Whether cloud starts count toward a bound on the runner (m-9): the plan lists the session limit among the bounds on a compromised server, and the build exempts cloud starts without a recorded call.
- Whether the daemon may close the link on a flood of junk frames (I-3, second fix), which changes what a misbehaving but honest server sees; the summary-line fix needs no ruling.

## Also seen

- `runner/config.ts:51-55` accepts any absolute folder string and `Sessions.busy` compares strings (`sessions.ts:20-23`), so `/srv/one` and `/srv/one/` in one project's list are two folders and can run two sessions in one checkout; normalising with `resolve` at parse time closes it (not probed).
- A cloud start is refused `busy` when every folder of the project runs a local session (`folders.ts:68-69` applies to cloud too); that may be intended (no upload of a tree mid-edit), but no test or call says so.
- `refusedStart` parses each malformed frame a second time (`daemon.ts:55`), up to 2 MiB of JSON per junk frame; with I-3's fix it matters less.
- `backoff.after` doubles the next wait even when the scheduled reconnect is cancelled (`backoff.ts:116`), and has no jitter, so every runner of hers reconnects in step after a server restart; harmless at her scale.
- `started.mode` is taken from the frame (`daemon.ts:145`), which equals the config's only because `start.ts:408` checked it; the report says the config's mode, and taking `answer`'s mode would keep that true if the check ever moves.
- `daemon-cloud.test.ts` was written after its code; the builder's two mutations show it bites, and here the `say` test also fails without `daemon.ts:160` (the log text differs), so the four tests would fail without their code; untested: a cloud agent that throws, a cloud start during `stopAll`, and a cloud start whose `started` cannot be sent (m-1).
- `Object.hasOwn(deps.local, kind)` (`start.ts:332`) is unreachable for parsed input (removing it leaves all 51 tests passing), since `cloud` returns earlier and the parser admits no other kind; it is harmless as a guard and needs no test.
- `the_log_of_a_full_run_holds_neither_token_runner_key_nor_brief` checks frames after `hello` for the session token but not the machine token or the brief; adding both costs nothing.
- `settle()` (`daemon-world.ts:81-83`) waits five `setImmediate` turns; enough today, but a chain longer than five awaits will look settled when it is not, which is why the flood probe needed 55 rounds.

Counts: Blocking 0, Important 3, Minor 11
