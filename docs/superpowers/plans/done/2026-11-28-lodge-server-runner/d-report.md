# Step 4, wave 3, slice D: the daemon

Model: Claude Opus 5.5 (builder), every step, no subagents.
Worktree `server-runner-d`, branch `server-runner-d`, base a81692f.
Commits: 9128d3c (folders, sessions, log), 022f15c (daemon, start decision, back-off, runner spawner, tests).

## What was built

- `ts/src/runner/folders.ts`: `pickFolder(config, project, busy, settings)`: the first free mapped folder whose `.lodge.toml` names this runner's server (both through `serverUrl`) and the project; `unknown-project`, `busy`, or `folder-mismatch` otherwise. The project is looked up with `Object.hasOwn`, and a busy folder's settings are never read.
- `ts/src/runner/sessions.ts`: `Sessions`, the live local sessions: at most `config.limit`, one per folder, one per session ID, and the last `say` position delivered per session. It holds no token.
- `ts/src/runner/log.ts`: `startLine`, `refusalLine`, `endLine`, built field by field from the parsed frame's checked IDs and names (session, task, project, agent, mode, folder through `oneLine`, starter, root, depth); never a brief, a message, a token, or a key.
- `ts/src/runner/start.ts`: `launch`, the start decision against the runner's own config, and `available(deps, kind)`, the one predicate both `hello`'s agent list and a start use; also holds `DaemonDeps` and `CloudAgent` (re-exported by `daemon.ts`, see Calls made).
- `ts/src/runner/daemon.ts`: `daemon(deps)`: `nonce`, `connect`, `stopAll` as the plan states them.
- `ts/src/runner/backoff.ts`: `backoff(timers)`: 1 second doubling to 60, `reset()` back to 1, on the injected timers.
- `ts/src/runner/spawn.ts`: `runnerSpawner(timers, log)` = `bunSpawner(timers, log, { isFolder })` with `config-file.ts`'s `isFolder`.
- `ts/src/runner/index.ts`: exports of the above.
- Tests: `ts/tests/runner/{folders,sessions,log,backoff,daemon,daemon-refusals,daemon-sessions,daemon-cloud}.test.ts`; helpers `ts/tests/runner/link-pair.ts` (`linkPair()`, two in-memory ends with `drop()`) and `ts/tests/runner/daemon-world.ts` (deps, a spawner of one `MemoryChild` per spawn, a fake server with `challenge`, `handshake`, `drop`). No helper makes a temporary folder, so `CLEANUPS` is unchanged.

### The daemon's behaviour

- Handshake: the first frame must be a `challenge` whose proof equals `proof(serverKey(token), nonce)` (by `sameText`); otherwise the link closes (4002 for a wrong proof, 4003 for any other frame) and no `hello` is sent. Then `hello` with `runnerKey(token)`, the live local sessions, and `available` kinds' modes. Then a `welcome` naming this machine (else 4003); it stops every live local session not in its list.
- Each `connect` needs a fresh `nonce()`; a connect without one is closed (4003). A newer link closes the older one.
- No frame from the server for 90 seconds closes the link (4004), on the injected timers.
- A malformed `start` naming a well-formed session is answered `refused` (`depth` for a depth problem, `brief-too-long` for a brief over 1 MiB, else `malformed`); any other malformed frame after the handshake is dropped and logged without its body; before the handshake it closes the link.
- Starts are decided one at a time (one promise chain), in this order: session already live (`malformed`), depth above `MAX_DEPTH`, agent kind (`Object.hasOwn` on `config.agents` and on `deps.local`; cloud needs `deps.cloud`; local kinds need an absolute `HOME`; else `agent-off`), Codex `workspace-write` (`mode-off`), the frame's mode against the config's (`mode-off`), a missing token for a local kind (`malformed`), the machine's limit (`limit`), then the folder (`unknown-project`, `busy`, `folder-mismatch`).
- A start whose link is no longer current after the folder check starts nothing and is logged.
- A local start builds `LocalStart` from the config only: the executable, the mode, the folder, `configFolder = dirname(configPath(env, HOME))`, `claudeFolder = HOME/.claude`, and the prompt `lodgeLine(start)` + newline + brief; the token goes only into `LocalStart`, which L's agent passes to `sessionEnv`.
  L's thrown `Refused(reason)` becomes that reason; any other `Error` from the agent or spawner becomes `agent-off`, logged as `spawn failed: <error name>`.
- `started` carries the config's mode; if it cannot be sent, the session is stopped.
- Replies are sent as they come, each bounded to 256 KiB of UTF-8 (call 20: a longer one is replaced by a sentence naming its size, since a frame over 2 MiB would close the link); `exited` is sent once, after the replies have ended or 1 second after the process exit on the injected timer, then the session leaves `Sessions` and an end line is logged.
- `say` to a local session is delivered only above its last delivered position, prefixed by `lodgeLine(…, "message")`, and answered `relayed` once the agent took it. A `say` with a cloud ID, or for a session not live here, is dropped and logged.
- `stop` stops the session; `ping` is answered `pong`.
- `stopAll` refuses further starts (`limit`), waits for the start in progress, stops every session, and waits until each `exited` is sent.
- Cloud start when `deps.cloud` is set: the `--cloud=` argument over 120 KiB of UTF-8 is refused `brief-too-long` before the agent runs; the agent's answer becomes `started` with the cloud ID or `refused` with its reason; a cloud start holds no folder and is not a live session.

## Tests, each seen failing first

Failing-first lines (each file before its module existed):
- `folders.test.ts`: `SyntaxError: Export named 'pickFolder' not found in module '…/src/runner/index.ts'.` (13 tests)
- `sessions.test.ts`: `SyntaxError: Export named 'Sessions' not found …` (7)
- `log.test.ts`: `SyntaxError: Export named 'endLine' not found …` (6)
- `backoff.test.ts`: `SyntaxError: Export named 'backoff' not found …` (3)
- `daemon.test.ts`, `daemon-refusals.test.ts`, `daemon-sessions.test.ts`: `SyntaxError: Export named 'daemon' not found …` (15, 22, 10)
- `daemon-cloud.test.ts` (4) was written after the cloud branch of `start.ts`, so it was never seen failing for want of code; instead two mutations were run against it: removing the 120 KiB check failed `a_cloud_start_whose_argument_is_over_the_limit_is_refused_before_the_agent_runs`, and answering `cloud: null` failed `a_cloud_start_is_answered_with_its_cloud_id_and_holds_no_folder`.

Since the daemon tests passed on their first run after the code, mutations were run to show they bite (each restored after): no proof check (2 fail), no position check (1), `exited` before the replies drain (3), `welcome` stopping nothing (1), no reply bound (1), no Codex `workspace-write` refusal (1), no machine limit (1), no mode comparison (1).

Plan's test list, where each is:
- each refusal: `daemon-refusals.test.ts` (`the_daemon_refuses %p` and the three after it, the malformed-start table);
- a wrong server proof closes before any `start` is read and no `hello` is sent: `a_wrong_server_proof_closes_before_any_start_is_read_and_sends_no_hello`, `a_proof_over_another_nonce_closes`;
- a start runs the agent with the recorded argument list and the token only in its environment: `a_start_runs_the_agent_with_the_fixed_arguments_and_the_token_only_in_its_environment`;
- two `say`s at one position deliver once: `two_says_at_one_position_deliver_once_and_are_relayed_once`;
- a reply just before exit arrives before `exited`, `exited` once: `a_reply_written_just_before_exit_arrives_before_exited_and_exited_arrives_once`;
- `welcome` without a running session stops it: `welcome_without_a_running_session_stops_it`;
- `stopAll` leaves no child: `stop_all_leaves_no_child_and_reports_each_exit`;
- the log of a full run holds neither token, runner key, nor brief: `the_log_of_a_full_run_holds_neither_token_runner_key_nor_brief` (also the machine token and the message and reply texts; and no frame after `hello` holds the session token).
- "Done: a fake server drives a local session from `start` to `exited`": the same full-run test, over `linkPair` with an in-memory child.

## Calls made

1. **`DaemonDeps` gains `version`.** `hello` must carry the version (call 6) and the plan's `DaemonDeps` has none; `main` (W) passes `package.json`'s. Cost if wrong: one field moved.
2. **`DaemonDeps` and `CloudAgent` are declared in `start.ts` and re-exported from `daemon.ts`**, so `start.ts` (needed to keep `daemon.ts` under 300 lines) imports no type from `daemon.ts` and there is no cycle. `#runner` exports them as the plan names them. Cost if wrong: none outside the package.
3. **`hello` reports exactly the kinds a start would accept** (`available`): Codex in `workspace-write`, `cloud` without a `CloudAgent`, and every local kind without an absolute `HOME` are left out, so the server never sends a start the runner must refuse. Cost if wrong: the server's `mayStart`/`startRules` sees a kind missing rather than refused.
4. **Every local kind, not only Claude Code, needs an absolute `HOME`**, since `LocalStart` requires `configFolder` and `claudeFolder` for both. Cost if wrong: a Codex runner without `HOME` refuses starts it could run.
5. **A plain `Error` from the agent or the spawner is `agent-off`**, logged by error name only (never its message). A missing folder is caught earlier as `folder-mismatch`, since `FolderSettings` answers null for a folder it cannot read; only a folder removed between the check and the spawn reaches the spawner's own refusal. Cost if wrong: a refusal reason less exact than it could be; the log line names the error.
6. **A second `start` for a session already live is `malformed`**, since `REFUSALS` has no closer code. Cost if wrong: one new code in `core`.
7. **Starts are decided one at a time by one promise chain in the daemon**, so the limit and the folder pick cannot both pass for two starts; a cloud start holds the chain for as long as its `CloudAgent.start` takes (up to the 60 seconds of call 23 once C1 builds it). Cost if wrong: C1 moves cloud starts out of the chain.
8. **Daemon close codes are its own: 4002 wrong server proof, 4003 protocol (frame out of order, no fresh nonce, a newer link, welcome for another machine), 4004 no frame for 90 seconds.** H2's server-side codes are separate; 4001 (version) is the server's. Cost if wrong: renumbering at the merge.
9. **The runner closes a link silent for 90 seconds**, mirroring the server's ping every 30 and drop after 90 (call 22), so a dead server is noticed and W reconnects. Cost if wrong: one timer.
10. **The reconnect back-off is `backoff(timers)` in `runner/backoff.ts`**, which W calls around `websocket-link.ts`; the daemon itself does not make links (`connect(link)` takes one). Cost if wrong: W writes its own and this goes.
11. **Replies and `exited` go to whatever link is current; while no link is up they are dropped and logged.** The next `hello` lists only live sessions, so the server ends a session that exited meanwhile; a reply made while no link was up is lost. Cost if wrong: a buffer per session until the next `welcome`.
12. **`exited` waits for the replies to end, or 1 second after the process exit on the injected timer**, as L's terminal drain does, so a grandchild holding standard output open cannot keep `exited` from being sent. Cost if wrong: a reply later than 1 second after exit is lost.
13. **A reply over 256 KiB is replaced in the daemon** with "lodge: the session's reply of N bytes is over the 262144 a reply may carry, so it was not sent.", call 20's rule, since only the runner can keep the frame under the 2 MiB that closes the link. Cost if wrong: T or H1 also bound it, harmlessly.
14. **A `say` with a cloud ID is dropped and logged** until C1 builds cloud follow-ups (`CloudAgent.followUp` exists in the interface; its caller needs the project's folder, which the `say` frame does not carry). Cost if wrong: C1's to add.
15. **After `stopAll` begins, starts are refused `limit`.** Cost if wrong: a different code on shutdown.
16. **`linkPair()` lives in `ts/tests/runner/link-pair.ts`**, delivering synchronously, with `drop()` to make one end's sends answer false; H2 can import it from there. Cost if wrong: H2 writes a second one, a SAME-1-style duplicate the merge must fold.
17. **`runnerSpawner(timers, log)` in `spawn.ts`** is the wiring of `config-file.ts`'s `isFolder` into `bunSpawner`; `bunSpawner` keeps `isFolder` required. W constructs the spawner through it. Cost if wrong: none.

## Session token

The token reaches the daemon in the `start` frame, is passed into `LocalStart.token` only, and L's agent puts it into the child's environment through `sessionEnv`.
`Sessions` entries hold the session ID, task, folder, and `AgentSession`, never the token; the frame is referenced only by the start chain's closure until that start is decided.
Log lines are built from named fields (`log.ts`), refusal frames carry a code only, and errors are logged by name only.
Not proved by a test: that nothing below `Bun.spawn` keeps the environment object; that is the runtime's.

## Gate

`flock heavy.lock timeout 3600 systemd-run --user --scope -p MemoryMax=2G sh scripts/check-ts.sh` at 022f15c: exit 0, 39 seconds wall.
Biome: 532 files, 0 errors, 0 warnings, 217 infos (all `useLiteralKeys`, the repository's existing pattern; three are mine, `env["HOME"]` in `start.ts:68` and two in `daemon.test.ts:136-137`, which the index-signature setting of `tsc` requires).
`tsc` clean; depcruise: no violations (550 modules, 2117 dependencies); knip clean.
`bun test`: 3209 pass, 0 fail, 282 files, 29.06 seconds.
Three slowest test files (a junit run outside the gate): `tests/api/challenge-limit.test.ts` 3.39 s, `tests/e2e/hook-reports.test.ts` 2.30 s, `tests/hook/entrypoint.test.ts` 2.26 s; none is mine, each of mine runs in about 0.1 s.
No test failed, so no load-sensitive rerun was needed.
That junit run was a second full `bun test` started outside the heavy lock by mistake, at `nice -n 19`.

## Not done

- Cloud follow-ups (`say` with a cloud ID): C1.
- The WebSocket link and `lodge runner serve`: W, which calls `daemon`, `runnerSpawner`, and `backoff`.

## Also seen

- `ts/src/core/runner-messages.ts:10`: `REFUSALS` is not exported, only the `Refusal` type; fine for D (the type suffices), noted since the brief names `REFUSALS`.
- `ts/src/core/runner-messages.ts:224-226`: an unknown field's name goes into the parser's `why` text verbatim; a caller logging `why` would log a supplied key. The daemon logs no `why`.
- `ts/src/runner/agents.ts:7`: `LOCAL_AGENTS` is a plain object; the daemon checks `Object.hasOwn(deps.local, kind)` before indexing it.
- `ts/src/runner/local-agent.ts:3-12`: `AgentSession` gives no way to learn when a `say` was actually written to the child; `relayed` is sent once `say()` resolves, which for Claude Code is when the message is queued or written, not when the agent read it. Delivery stays at least once (call 20).
- `ts/src/runner/agent-claude.ts:91-93`: `say` after exit writes to the child, which logs "write after exit ignored"; the daemon may relay a `say` that arrives between exit and the end of the drain, and answer `relayed` for it.

## Fix round

Head 60b30ee on `server-runner-d`, pushed.
Model for every step: Claude Opus 5.5.

### Findings and what was done

- I-1: a start beyond `config.limit + 4` pending is refused `limit` at once, and the frame is not queued, so its brief and token are not kept (`daemon.ts` `queue`).
  A cloud start runs outside the start chain in `cloud-start.ts`, one in flight; a second one meanwhile is refused `busy`; no answer in 70 seconds gives `no-cloud-id`, and a late `started` is logged.
  `stopAll` stops the live sessions and waits for their follows only; a start still being decided spawns nothing, because `launch` checks `!stopping` before spawning, and is refused `limit`.
  Tests: `daemon-bounds.test.ts` (pending bound, `stopAll` resolving while a folder read hangs, slow cloud start).
- I-2: says waiting for a session are bounded at 8 and at 4 MiB of UTF-8 (`sessions.ts` `take`); a say over the bound is not written and not relayed, and is logged "say for X at N refused: busy" through the junk limiter.
  A reply frees the oldest waiting say (the first reply answers the brief).
  It is not sent as a `refused` frame, because H2's hub reads `refused` only as the answer to a pending start and drops any other as junk; see the calls.
  For H2 and T: `relayed` still means queued for the child, not read by it; it is now also sent again for a duplicate (m-10).
- I-3: `junk.ts` logs the first 5 junk lines in full per 60 seconds and one line "dropped N more junk frames" at the interval's end; 100 junk frames in a row close the link with 4003 "too many junk frames", and W's normal back-off reconnects.
  Start lines go through `log` directly and never through the limiter, so no flood drops them.
- m-1: a cloud session whose `started` cannot be sent logs "cloud session X started, server not told".
- m-2: `current` is replaced on `welcome`, not on `connect`; `connect(link, ready)` calls `ready` after the welcome, for W's back-off reset.
- m-3: a session is marked ending when its process exits, and a say for it is dropped without `relayed`.
  Not done: the position is still recorded before `say` resolves, since recording it after would let a duplicate arriving meanwhile be delivered twice; a `say` that rejects stops the session instead.
- m-4: every discarded promise has a catch; a rejecting `say`, `stop`, or `exited` ends that session (`exited` with code null) and the daemon goes on (three tests).
- m-5: `Parsed`'s refusal carries `problem` (a `FrameProblem` code), `type`, `field` (a shape field name, never the supplied one), and `session` (only a well-formed r- ID); the daemon decides on those (`frames.ts` `malformedReason`) and parses a malformed frame once.
  For the merge: core's `why` for an unknown field is now "unknown field", without the name, and H2's string test on it can go.
- m-6: `exited_is_sent_one_second_after_exit_when_standard_output_stays_open` and `a_session_whose_started_cannot_be_sent_is_stopped`.
  Mutations run: the drain timer replaced by a no-op fails the first; the halt after an unsent `started` removed fails the second.
- m-7: `no_session_token_is_reachable_once_the_session_started` builds the token from random bytes, keeps only its SHA-256, and after `Bun.gc(true)` reads `Bun.generateHeapSnapshot("v8")`.
  It counts only strings that are the target of an edge, because the snapshot's string table also keeps names no node refers to, and JSC's conservative stack scan keeps a few strings as roots only.
  It bit under two mutations: the token pushed onto a module-level array in `start.ts`, and a closure in `daemon.ts`'s `start` keeping the start frame.
  The second found a real retention: closures defined inside `start` shared its scope with the frame, so `began` is now defined outside it.
  Time: about 40 ms alone; 1519 ms inside the gate's full run (182349 strings held), because the heap is then large; the time is only logged.
  The error-text half: `an_error_whose_text_holds_the_token_leaves_no_token_in_the_log`.
- m-8: `available` answers `agent-off` for `claude-code` when `deniedTools` throws, so `hello` leaves it out, and the challenge logs "claude-code off: <the rule's sentence>".
- m-9: cloud starts hold a slot of the machine's limit while they run and for an hour after `started`, since the runner never sees a cloud session end.
- m-10: a say at or below the delivered position answers `relayed` again without delivering it.
- m-11: left for the merge; the codes are in the table below.
- Also seen, fixed: `started.mode` is taken from the launch answer; the full-run log test also checks that no frame holds the machine token or the brief (passes, a stronger check, not failing first).

### Failing-first lines

- `sessions.test.ts`: "TypeError: sessions.take is not a function".
- `runner-message-refusals.test.ts`: "error: expect(received).toEqual(expected)" (no `problem`, `field`, or `session` on the refusal).
- `daemon-bounds.test.ts`, all seven: "error: expect(received).toEqual(expected)", the junk-rate test "error: expect(received).toBeLessThanOrEqual(expected)".
- `daemon-faults.test.ts`: "error: expect(received).toEqual(expected)" (drain, unsent `started`, rejecting agents, `hello`), "error: expect(received).toContain(expected)" (cloud not told), and "error: gone" (the rejecting `exited` ended the test run, as m-4 says).
- The heap test, first run against a mutation keeping the token: "expect(received).toBe(expected) Expected: false Received: true".

### Bounds

| What | Bound |
| --- | --- |
| Pending starts | `config.limit + 4`, then refused `limit` at once |
| Cloud starts | one in flight (else `busy`), 70 s wait then `no-cloud-id`, slot held 1 hour after `started` |
| Says waiting per session | 8, and 4 MiB of UTF-8 text |
| Junk log | 5 lines per 60 s, then one count line per interval |
| Junk in a row | 100, then the link is closed 4003 |

### Close codes (m-11)

| Code | Meaning on the runner |
| --- | --- |
| 4002 | the server's proof is wrong |
| 4003 | protocol: no challenge first, no welcome after hello, no fresh nonce, a malformed frame before ready, welcome for another machine, a newer link, too many junk frames |
| 4004 | no frame from the server for 90 s |

### Calls made (rulings are the coordinator's)

- I-1, I-2, I-3, m-4 to m-9 as ruled by the coordinator; cost if wrong: an honest server with more than `limit + 4` starts queued sees `limit` refusals it must retry, and one slow cloud start makes a second refused `busy`.
- Mine, say over bound logged and dropped, not sent as `refused`: cost if wrong, the server is not told and resends on its own schedule; if H2 later reads a say refusal, the daemon sends one in one line.
- Mine, cloud slot held for an hour: cost if wrong, a runner with many short cloud sessions refuses local starts for up to an hour.
- Mine, junk counter reset by any good frame, and a refused start counts as junk: cost if wrong, a server sending only bad starts is closed after 100.

### Gate

`flock … sh scripts/check-ts.sh` from the worktree root: exit 0, wall 42 s; Biome clean (219 infos, no warnings), tsc, depcruise (556 modules), knip clean; `bun test` 3237 pass, 0 fail across 285 files in 33.20 s.
Slowest files (from two further `bun test --reporter=junit` runs under the lock, the first one's output lost to a parse error): `tests/api/challenge-limit.test.ts` 3.50 s, `tests/e2e/hook-reports.test.ts` 2.33 s, `tests/hook/entrypoint.test.ts` 2.18 s.
Modules: `daemon.ts` 294 lines, after moving the reply bound and malformed reason to `frames.ts` and the agent list to `start.ts`.

### Left, with the reason

- Folder normalisation in `config.ts` (`/srv/one` and `/srv/one/` as two folders): a config parsing change outside the daemon, with its own tests; for the merge or a later slice.
- `backoff.after` doubling on a cancelled reconnect and no jitter: W's module, harmless at her scale.
- A cloud start refused `busy` when every folder runs a local session: needs her ruling, since not uploading a tree mid-edit may be intended.
- Logging the runner's own error messages beyond the rule problem (m-8's second half): needs telling runner-raised errors from unknown ones at each throw site, more than a few lines.

### Also seen

- The heap test's time grows with the suite's heap (40 ms alone, 1.5 s in the full run); if the suite grows a lot, it may move to its own file run alone.
- An extra full `bun test` ran outside the lock earlier in this slice, by mistake.
