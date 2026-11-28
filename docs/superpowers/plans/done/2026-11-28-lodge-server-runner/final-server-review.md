# Step 4 final review: the server side

Model: Claude Opus 5.5 (one agent, no subagents).
Branch `server-runner` at 085104b against `origin/main` at 30e5cea, read in `server-runner`, nothing changed there.
Scope: `ts/src/core`, `ts/src/app`, `ts/src/store`, `ts/src/api`, `ts/src/hook`, `ts/src/main.ts`, the page, and their tests.

Status: done.

## Findings

### I-1 (Important) Revoking a machine leaves its sessions live and their session tokens valid

`ts/src/api/machines.ts:34` only appends `machine-revoked`; nothing ends the machine's live placements, and `dispatch.lost` is a no-op (`ts/src/app/dispatch.ts:234`).
The hub drops the link at the next ping (`ts/src/api/runner-hub.ts:248-250`), and the revoked runner never says `hello` again, so `welcome` (`dispatch.ts:195-202`), the only path that ends placements of a machine that went away, never runs for it.
What happens: plan section 5 says that after a stolen machine token or a compromise "she revokes each machine" (plan `:396`, `:398`), and that whoever holds the machine token receives the session tokens of that machine's starts (`:336`).
After the revoke, every `claude-code` session placed on that machine stays live (`placements.live` is "run not ended", `ts/src/store/placements.ts:21-38`), so its session token is still accepted by `authenticate` (`ts/src/api/auth.ts:29-31`), still writes on its task, and still passes `launchOperation`'s "live session" test (`ts/src/api/agent-launch.ts:22-26`), so it keeps asking for starts (held, since its machine is offline) until she finds each session on the page and stops it.
The live placements also count against `MAX_LIVE_PER_ROOT` for their chains (`ts/src/app/start-rules.ts:127-131`).
The plan's own fence for K-checks says "a machine registered for the check and revoked after, and every session token checked refused after" (plan `:430`), which today holds only because the check also ends its sessions.
Smallest fix: in `machine-revoke`, after `revokeMachine` answers true, end every live placement on the machine through dispatch (`for (const { project, placement } of await placements.liveOn(machine)) await dispatch.stop(person, project, placement.session)`, or a `dispatch.machineRevoked(machine)` that calls `endTree` as the person with "stopped"), and close the hub's link at once rather than at the next ping; test: register, place a session, revoke, then the session token gets 401 and the placement is not live.
Verified by running: a probe in a scratch worktree (`tests/api/probe-final.test.ts` over `runner-world.ts`) registers the laptop, launches one session, revokes the machine, and reads `session-show` with the session's token: 200 before the revoke, 200 after it, and the placement still live; `grep -rn revokeMachine ts/src` shows the one caller.
Verdict: must fix before main (it is the revocation path the threat sketch relies on).

### I-2 (Important) An `exited` frame holds back the same link's `started` frame for 90 seconds, and the start is torn down

The hub handles each link's frames one after another (`ts/src/api/runner-hub.ts:220-221`, `act` awaited per frame), and `exited` awaits dispatch's `endIn` (`ts/src/app/dispatch.ts:226-231`), which waits in the root's chain (`dispatch.ts:48-60`, `:71`) behind any launch in flight there.
A launch in flight in that chain awaits `hub.start` (`ts/src/app/dispatch-launch.ts:406`), which only the link's `started` frame settles (`runner-hub.ts:124-153`), and that frame is queued behind the `exited` it is waiting for.
What happens: a session of a chain exits on machine M while another start of the same chain is pending on M (the person launching a second session on a task that already has one, or a session's own start of a child on its own machine).
The runner answers `started` at once, the server answers nothing for 90 seconds (`START_MS`, `runner-hub.ts:27`), then refuses the launch with "the runner did not answer its start" and sends `stop` for the session that had started.
Meanwhile every later frame of M (every session's replies, every other chain's `started`) waits behind it, so starts of other chains on M can time out the same way, and 64 queued frames close the link as a flood (`runner-hub.ts:214-217`).
A cloud start widens the window to the runner's 75-second wait (`ts/src/runner/cloud-start.ts:8`); one lost that way leaves the cloud session running in the cloud, unplaced.
`hello` has the same shape: `welcome` ends missing sessions through `endIn` (`dispatch.ts:195-198`) inside the queue, so a reconnect waits for any launch in flight in those chains.
Verified by running: the scratch probe launches one session, launches a second with the fake runner holding its answer, sends `exited` for the first and then `started` for the second; after 50 flushes the launch has no answer, and after the 90-second timer it is `{"kind":"refused","why":"session r-777777 never started: the runner did not answer its start"}`, with `stop` sent for the session the runner had started.
Smallest fix: settle `started` and `refused` in `receive` instead of the queue (they are synchronous, and the runner sends them before any frame of that session), or let `exited` and `welcome` record the exit and start `endIn` without awaiting it in the frame queue (failure logged as now); add the probe above as the test.
`runner-hub.ts` is at 299 lines, so the first form of the fix needs the file split first (the frame queue and `settle` are a natural cut).
Verdict: must fix before main (a normal sequence of frames loses a start that succeeded, and stalls the machine's link).

### M-1 (Minor) The server's stop now cuts HTTP requests in flight
`ts/src/api/serve.ts:66-72` stops with `server.stop(true)` and resolves at once whenever socket handlers are passed, and `ts/src/api/setup.ts:122-133` always passes them when runners are wired, so every production stop is a forced one.
On `main` the stop was graceful (`server.stop()` waited for requests in flight).
What happens: a SIGTERM while a person publishes, or while a runner posts a report, resets that connection; the store's transaction has usually committed, so the client sees a network error for a write that landed and may retry it.
Smallest fix: close the sockets, call `server.stop()` without force and without awaiting its promise, then force only after `server.pendingRequests` reaches 0 or a bound of a few seconds passes; test with a slow handler in `tests/api/serve.test.ts`.
Not verified by running (it needs a real signal against a real `Bun.serve`); traced by reading.
Verdict: may land, record.

### M-2 (Minor) `dispatch.relayed`'s cloud fallback ignores the machine and the project
`ts/src/app/dispatch.ts:220-222` falls back to the first live cloud placement whose session ID matches, in any project and on any machine.
The hub accepts a `relayed` only for a session in its `says` map said to that machine (`runner-hub.ts`, the `relayed` case), and `says` is keyed by the session ID alone, as is the relay's `routed`.
What happens: only if two projects hold one `r-` session ID at once (IDs are per project, six random characters) can one runner's `relayed` move the other project's cloud placement's `relayed`, so that project's follow-up is skipped.
Smallest fix: filter the fallback by `l.placement.machine === machine`, and key `says` by project and session.
Not verified by running (needs a forced ID collision).
Verdict: may land, record.

### M-3 (Minor) The handshake secret is written into the event log
`ts/src/store/accounts.ts:278` appends `handshake-secret-drawn` with the secret in its body; plan line 131 and section 5 call `s` "drawn once per server process".
H2 kept it in the store on purpose (`tests/store/machines.test.ts`, "the_handshake_secret_is_drawn_once_and_kept_in_the_store"), and `s` only blinds the challenge for unknown machine IDs, so a reader of the database learns which machine IDs exist and nothing more; the machines' own keys sit in `machine-registered` bodies in the same file already.
What happens: any copy of the database (a backup) carries `s` for good, since events are never deleted.
Smallest fix: none needed for the threat it guards; record the deviation in the plan's call 5 so the next reviewer does not read it as a leak.
Verdict: may land, record.

## The seven items

1. Seams.
   Launch, held start accepted, relayed reply, stop, lost start, and cloud reply each go from the operation (`runner-operations.ts`, `agent-launch.ts`, `sessions.ts`) through `runners.ts`'s wrapped events to dispatch and the stores and back; each is checked once at its operation and once in dispatch (`dispatch.stop` refuses a project token and limits a session token to the sessions below it).
   The one seam that breaks is the hub's frame queue against dispatch's root chains (I-2).
2. The stop fix and the joins.
   `runnerSocket().stopping()` closes every connection and reports `closed` for attached ones, so the hub answers pending starts `lost`; the cost is M-1.
   The server-side joins (bea25cd, b9a07dd, ad2c7c0, 3fa68aa, efba909, d96765b, f60a441) read as their messages say; bea25cd moved the `placed` check from the hub to dispatch, and `dispatch.reply` and `dispatch.exited` look the placement up by machine and session (`placements.onMachine`), so nothing was lost by the move.
3. Tokens.
   Person-only operations go through `personOperation`; `machine-register` is the one public one; `lodgem_` tokens are refused by `authenticate`.
   A session token reports only on its own session (`ts/src/app/runs.ts:75-78`), launches only while its placement is live (`agent-launch.ts:22-26`), stops only below itself, and cannot call `session-start` (`mayRecordSession`); nothing it can call widens its own rights.
   The gap is the end of a session token's life when its machine is revoked (I-1).
   Known call 25 stands: any project token may reply as any live cloud session of its project.
4. Known items.
   - The exporters' retry loop: unchanged from `main` (`git diff origin/main...085104b -- ts/src/app/exporters.ts` is empty); may land, record.
   - The relay reading the whole project on each pass (`ts/src/app/relay.ts:45`, `:101`): costs grow with the project, not with the sessions; may land, record.
   - `published` before commit (`ts/src/app/threads.ts:210`): on the server `SqliteStore.publish` answers inside a committed transaction, and the git path that stages never uses `notifying`; may land, record.
   - The relay chain map evicting at 4096 (`relay.ts:7`, `:80`): an evicted chain can run beside a new one for one session and send one say twice, which the runner's position check absorbs; may land, record.
   - A dropped `relay.answered`: now caught; with both calls in `ts/src/api/runners.ts:117` and `:122` removed in a scratch copy, `tests/api/cloud-identity.test.ts` and one more test fail (2 fail, 1040 pass over `tests/api` and `tests/app`); nothing to record.
   - `runner-hub.ts` at 299 lines: may land as it is, but the I-2 fix needs the split first.
5. Migrations and events.
   `git diff` on `schema.ts` removes no line, so 9 to 12 are appended only; `rebuild` clears every new table (`ts/src/store/events.ts:158-182`), and the rebuild tests for placements and starts settings, start items, and machines compare rows before and after.
   Placement, run, and start item events move no head (`events.ts:60-71` returns before the head update).
   The new log lines name machine and session IDs and error names only; no token, key, or text is logged.
   The one secret in the event log is M-3.
6. Hygiene.
   Over all 314 files, the only home paths in added lines are `/home/example`, `/home/someone`, and `/srv/example`; the only address is `ws://10.0.0.1` in a runner test; no key-shaped string; em-dashes occur only inside tests that assert their absence; no American spelling in the server-side source.
7. Test time.
   `bun test tests/api tests/app tests/store tests/core tests/hook` (2396 pass, 217 files, 20.2 s under the heavy lock) with a JUnit report: no test the branch added or changed runs over 1 second; the slowest is `runner-hub-faults.test.ts`'s frame-limit test at 0.66 s; the tests over 1 second (`challenge-limit`, `passkeys`) are unchanged from `main`.
   The changed tests wait on the fake clock only, and the branch adds no spawn on this side.

## Verdict

Not ready for `main`: two Important findings must be fixed first, I-1 (revoking a machine leaves its sessions and their tokens alive) and I-2 (an `exited` frame deadlocks a `started` frame of the same link for 90 seconds and tears down a start that succeeded).
Both fixes are small and each has a ready probe to become its test; with them fixed and the three Minor findings recorded, the server side may land.

## Also seen

- The page builds every node through `element` (`textContent`) and never uses `innerHTML`, and `action` disables a control while its call runs, so a double click sends one request.
- A reply to a thread that has closed is lost with only a log line.
- Stopping a tree marks its cloud runs ended, but the cloud session itself keeps running until it ends or is archived by hand.
- The opening message of a session's thread is written with the new session as its actor.
- `writeMessage`'s published relay pass is awaited inside the request, so a person's reply waits for the relay's database reads.
- The hook tells local from cloud sessions by `CLAUDE_CODE_REMOTE` and the cloud ID; a local session with the variable set would report as cloud.
- `main.ts`'s `listen` never stops the exporters, so a pending export retry timer can keep the process alive after SIGTERM (as on `main`).
- `dispatch.ts`'s in-memory `exits` set is lost on restart, so a reply frame arriving after a restart for a session that has already exited is written (bounded by `EXITS_KEPT` otherwise).

Model: Claude Opus 5.5 for every step.
The scratch worktree `final-server-probe` has been removed.

Counts: Critical 0, Important 2, Minor 3
