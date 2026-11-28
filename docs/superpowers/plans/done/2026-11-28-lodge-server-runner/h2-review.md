Counts: Blocker 0, Important 3, Minor 5.

# Review of slice H2: the runner hub and its socket

Reviewer: Claude Opus 5.5, security angle first (plan section 5), then correctness, the builder's calls, tests, and test time.
Branch `server-runner-h2`, head 23b0dcf, diff `git diff a81692f..HEAD`.
Probes ran in a detached scratch worktree (removed) and a scratch folder outside the repository; one loopback proof opened a real socket on 127.0.0.1 under `timeout` and `systemd-run --user --scope -p MemoryMax=2G`, as the dispatch allowed.

## Important

### I1 · One rejected event closes the whole link, and with it every other session's pending start and in-flight reply

`ts/src/api/runner-hub.ts:183-186` turns any rejection of `act` into `end(at, REASONS.failed)`, close 1011.
H1's `reply` (`origin/server-runner-h1:ts/src/app/dispatch.ts:156-167`) calls `deps.write`, which throws in two ordinary cases:
- the person closed the session's thread, then the session replies: `writeMessage` throws "`<thread>` is closed" (`ts/src/app/threads.ts:162`);
- a reply made only of hidden characters (for example a single U+200B): H1's `text.trim() === ""` lets it through, `cleanText` empties it, and `writeMessage` throws "the message is empty" (`ts/src/app/threads.ts:51-52`).
What happens: the machine's link closes with 1011; every pending start on that machine answers `lost`, so H1 ends those sessions; D's replies of other sessions sent while the link is down are logged "not sent: no link" and lost (`origin/server-runner-d:ts/src/runner/daemon.ts:109-110`).
The next reply of the same session does it again, so one closed thread, or one prompt-injected session that prints a zero-width space, keeps knocking its machine's link over, which is interference across sessions.
Verified with a probe test on the real hub and `hub-world.ts`: a `reply` whose handler rejects closed the link `{"code":1011,"reason":"the server failed; reconnect"}` and a pending start of another session answered `{"kind":"lost"}`.
The existing test `a_failing_event_handler_closes_the_link_without_its_message` (`tests/api/runner-hub-frames.test.ts:166`) pins this for `hello`, where closing is right.
Fix: close only when handling `hello` fails; for `reply`, `relayed`, `exited`, `started`, and `refused`, log `runner <m>: handling a <type> frame failed` and drop the frame, keeping the link.
H1 should also treat a closed thread and a reply empty after cleaning as a dropped reply, but the hub must not depend on every handler being total.
Test first: a rejected `reply` leaves the link open and another session's pending start still pending.

### I2 · `listen` with socket handlers never stops gracefully while a runner is connected

`ts/src/api/serve.ts:58` calls `server.stop()` on the first SIGINT or SIGTERM.
Bun 1.3.14 keeps that promise pending while any WebSocket is open.
Verified by a bounded loopback proof (scratch `Bun.serve` with this slice's websocket options and a raw client holding the link): `stop()` still pending after 3 s; `stop(true)` resolved at once; closing the socket with 1001 first and then `stop()` stayed pending too, since the peer must answer the close.
What happens once O wires it: under systemd the first SIGTERM leaves the server running until SIGKILL at the unit's stop timeout (90 s by default), killed mid-work; at a terminal the first Ctrl-C seems to do nothing, and only a second forces the stop.
Fix: when `sockets` is given, the first signal closes every open runner link with 1001 "the server is stopping; reconnect" and calls `server.stop(true)`; serve.ts keeps the set of open sockets it handed out as links, which keeps the hub out of it.
Test first in `tests/api/serve.test.ts`, with the existing `spyOn(Bun, "serve")`: with handlers and one opened fake socket, SIGTERM closes that socket with 1001 and calls `stop(true)`.

### I3 · A second link replacing the first leaves no trace anywhere

`ts/src/api/runner-hub.ts:216-217` ends the older link with 4004 and nothing else: no log line on the server, no event, no note.
Plan section 5 ("What the machine token grants") names this as the one thing that shows her a stolen machine token: "a second link closes the first and leaves a note she sees".
Concrete case: a thief with the token (read from `runner.json` by a Codex session, F-12) connects while her runner is in its reconnect backoff; the server closes nothing of the thief's, sends the thief her briefs and session tokens for that machine, and a `hello` with an empty `live` ends every local session there; when her runner reconnects, each side replaces the other at its backoff, each replacement ending the other's pending starts, and the only trace is a 4004 line in her runner's own log.
Nothing is unsafe beyond what section 5 already accepts for a stolen token, but the detection the plan counts on is missing.
Fix, smallest: log `runner <m>: a second link replaced the first` in `attach`, and add `replaced(machine)` to `HubEvents` so H1 or O writes the note on the machine record; which slice writes the note is the author's or the coordinator's call (H2's files hold no store change).

## Minor

### m1 · The unknown-machine challenge changes across a restart, so a repeated nonce tells known from unknown

`ts/src/api/runner-socket.ts:65` draws `s` once per process.
A known machine's proof `HMAC(kS, nonce)` is the same before and after a restart; an unknown one's `HMAC(s, machine ‖ nonce)` is not.
A prober who sends one nonce for a guessed machine ID before and after any restart learns whether the ID names a registered, unrevoked machine; the same holds around a revocation (the answer flips from the `kS` form to the `s` form).
How bad: low.
The prober needs the ID already (an `m-` ID has the `d-` form's entropy, not guessable in bulk), must straddle a restart it does not control, and learns only existence; it gains no key and no proof that answers any later challenge.
I did not check whether any agent-readable answer already names machine IDs; if one does, the oracle tells nothing new.
Smallest fix: keep `s` in the store, drawn once at first use (one server-level row beside the setup record; migration 12 if it needs a table), so it survives restarts; the revocation flip stays and is not worth a protocol change.
A boot ID echoed by the runner would also hide restarts, but needs P and D to change the proof, so it is the larger fix.
Otherwise record it as a residual: section 5's sentence "neither the challenge nor the close tells which machine IDs exist" holds within one server process.

### m2 · Frames to the runner are not checked against the 2 MiB frame limit

`ts/src/api/runner-hub.ts:79-84` sends whatever `frame(message)` gives.
H1 bounds the brief at 1 MiB of UTF-8 (`origin/server-runner-h1:ts/src/app/dispatch-launch.ts:87-89`), but JSON doubles every `"`, `\`, newline, and tab.
Verified by probe: a start whose brief is 1 MiB of `"` became a frame of 2,097,350 characters against `FRAME_LIMIT` 2,097,152; D's `parseToRunner` refuses it as malformed, so the start fails with a reason that says nothing of the size, and an oversize `say` is dropped by D and its position never advances.
Agent-written thread text reaches the brief, so an agent can push a task's brief over the frame limit.
Fix: in `send`, measure the frame's UTF-8 bytes; over `FRAME_LIMIT`, send nothing, answer a start `refused` with `brief-too-long` and a `say` `false`, and log by type.

### m3 · No bound on links that have not yet said hello

`ts/src/api/runner-socket.ts:113-141`: every upgrade with well-formed headers costs a store read (`machineKeys`), a 10 s timer, and lets the peer hold up to 2 MiB of an unfinished frame in Bun's buffer until the hello timer closes it.
Nothing caps how many such links are open at once, and the path is reachable from the internet over the Funnel (s-4w05xp).
Memory held is bounded only by the attacker's upload rate times 10 s.
Fix: count connections in the `looking` and `challenged` phases; above a small constant (32, say) close at once with 1013 "try again later", or answer the upgrade 503 in `http.ts`.
The per-link bounds after `hello` (64 frames, 8 MiB, 64 pending starts) hold and need no change.

### m4 · The 4096 bound on remembered `say` records is untested

Verified by mutation: deleting the eviction at `ts/src/api/runner-hub.ts:92` leaves all 35 hub tests passing.
Fix: a test that says to 4097 sessions and finds the first one's `relayed` dropped and the last one's heard.
On the question of starvation: a runner cannot add `say` records, since only the server's `say` calls `remember`, so one machine cannot starve another's records through the shared 4096; eviction costs at most a dropped `relayed` and a duplicate `say` that D drops by position.

### m5 · One close reason lives outside the module that holds every close

`ts/src/api/serve.ts:15` holds the binary-frame close `[4002, "send text frames; update the runner"]`, while `runner-close.ts` says it holds every close the link uses.
Fix: `REASONS.binary` in `runner-close.ts`, read by `serve.ts` (same package).

## Bounds, one by one

- 2 MiB a frame inbound: Bun's `maxPayloadLength` refuses it (from the frame header, as uWebSockets is built; not verified here), and the parser checks again (`ts/src/core/runner-messages.ts:213`).
- 64 frames or 8 MiB waiting per link: checked before the frame is queued (`runner-hub.ts:175`), after the parse; the parsed object is transient and the text already Bun's, so nothing grows past the bound; at the limit the link closes 4009 and its pending starts answer `lost`.
  "8 MiB" counts UTF-16 code units (`text.length`), not bytes; harmless, but the report's "8 MiB of text" is the right description.
- 8 MiB outbound: holds, see call 4; the buffer reaches the limit plus one frame, then the next send is dropped (status 0) and the hub closes 4010, while Bun itself closes the socket.
- 64 pending starts per machine: the 65th answers `lost` at once without a frame, tested.
- 4096 says across machines: see m4; not reachable by a runner.
- Before `hello`: unbounded in number, see m3.

## The handshake

- What is accepted before `hello`: nothing in the socket (`looking` closes on any frame, `challenged` sends the first frame to `hello()`, which closes on anything but a valid `hello`), and the hub refuses any frame before its own `hello` too; tested both sides.
- The proof both ways: the server proves `HMAC(kS, nonce)` before the runner sends `kR`, and checks `SHA-256(kR)` in constant time (`sameText`, 64 against 64 characters on both paths).
- Nonce freshness: the server does not, and need not, track nonces; freshness protects the runner, whose nonce is new per connect (D draws it per connect, `origin/server-runner-d:ts/src/runner/daemon.ts:234-236`).
  The server issues no nonce of its own, so a recorded `hello` would replay; under TLS nobody records it, and the plan accepts `kR` as a fixed value (call 5, section 5).
- The dummy `keyCheck`: the unknown and revoked paths run `check(key)` once and `sameText` against 64 zeros, the known path against the stored check; same calls, same lengths, same close (4003 with one reason), and the version is read only after a matching key.
  The remaining difference is the store read in `opened`: an absent row against a found and decoded one, a small difference in the challenge's latency; not measured, and unlikely to be measurable over the Funnel.
- Revoked during a link: the `valid` callback at each ping closes it within 30 s with the unknown-machine close; tested.

## A machine speaking for others

- Another machine: impossible; the machine ID comes from the proven upgrade header and no frame carries one.
- A session not placed on it: `reply` and `exited` ask `placedOn`, which H1 answers from the machine's live placements only (`origin/server-runner-h1:ts/src/app/dispatch.ts:73-75`), so an ended session is refused too.
- `started` and `refused` must answer a pending start on that link, with matching mode and cloud form.
- `relayed` must follow a `say` sent to this machine with `upTo` not above it, and `placedOn` for a local session; H1 keeps the position from moving back (`upTo > found.placement.relayed`).
- `hello`'s `live` reaches H1's `welcome`, which looks only at the machine's own live placements.

## The builder's calls

1. Challenge for unknown machines under a per-process secret, dummy check counted by tests: sound within a process; across restarts see m1.
2. One close, 4003, for wrong key, unknown, and revoked: sound.
3. Key before version: sound.
4. Only status 0 is closed, -1 is queued: sound, and the plan's call 22 is wrong on this point.
   Verified on Bun 1.3.14: `bun-types/serve.d.ts:1-21` documents 0 dropped, -1 back-pressure; the loopback proof sending 1 MiB frames to a client that does not read gave `[1048576, -1 ×9, 0 ×20]`, Bun closed the socket (1006), and later sends answered 0.
   So the outbound buffer holds at most the limit plus one frame, and counting -1 as closed would have dropped a healthy link at the second frame of any burst.
   The plan's call 22 and H2 text should be corrected through a recorded decision.
5. `runnerSocket(deps)`: sound; O wires an object.
6. `valid` asked at every ping: sound, matches section 5's "within one ping".
7. `opened` for `open`: sound; the file-writing rule matches `x.open(a, {...})` by name (`ts/tests/structure/calls.ts:174-178`).
8. Any frame resets the silence watchdog: sound; an authenticated runner keeping its own link alive costs nothing.
9. The hub answers `welcome`: sound; the cost is that `hello` is parsed twice (see "Also seen").
10. `started` must answer a pending start with the right shape: sound.
11. Placement checks: sound, and H1's code holds the other half as said above.
12. No attacker text in close reasons: sound; every reason is fixed text, a field name from the shape, or a version matching `VERSION`, so the 123-character cut never splits a character.
13. `live` counting: sound for local sessions; a runner reporting `exited` for a cloud session would lower it though a cloud start never raised it (D sends `exited` only from `follow`, so not today).
14. `linkPair` in `tests/core/link-pair.ts`: see below.
15. HTTP tests in `handler.test.ts`: fine.
16. The overloaded `Handler`: fine; the `as Handler` cast at `http.ts:121` is the price.
17. `{ data } as never`: fine at runtime; the serve test checks the data reaches `upgrade`.

## Which `linkPair` the merge keeps

Keep one file, `tests/core/link-pair.ts` (the `Link` type is core's, and both `tests/api` and `tests/runner` use it), with D's behaviour: each end joins on its own, frames sent before an end joins wait for it, and `drop()` (`origin/server-runner-d:ts/tests/runner/link-pair.ts`).
Add H2's `closed` record, which H2's tests read, and H2's reversible `writable` if D's one-way `drop()` does not cover a test.
D's buffering is the more general behaviour: the hub and socket worlds join both ends at once and lose nothing by it, while the daemon's world needs it.

## The module that opens the server socket

`ts/src/api/serve.ts` is thin: the `Bun.serve` call, the mapping of a Bun socket to a `Link`, and the binary close; the rest is the existing signal handling.
The two `Bun.serve` branches could be one call with `websocket` spread in only when given, a small cleanup.
The structure rule holds: outside `api`, `Bun.serve`, `Bun.listen`, and `Bun.connect` were already refused (`calls.ts:197`); inside `api`, only `src/api/serve.ts` may use them (`calls.ts:202-207`).
It is syntactic: `Bun["serve"]` or `const { serve } = Bun` passes; a tripwire, as the other call rules are.

## Tests

- Mutations the builder named were not rerun; the ones I ran: removing the say eviction passes everything (m4); `send` mapping in the serve glue is pinned by `[7, -1, 0] → [true, true, false]`.
- Untested: a rejected non-hello event (I1, and the existing test pins the wrong outcome for it), stopping with an open link (I2), the replacement trace (I3), oversize outbound frames (m2), the eviction (m4), and the socket and hub joined together (each is tested against a fake of the other).
- `the_log_holds_no_key_nonce_or_proof` (`tests/api/runner-socket.test.ts:211`) mostly guards against future log lines, since these paths log nothing today; acceptable as a guard.

## Test time

Nothing to report: no real waiting, no spawn, fake timers throughout; the builder's files run in 0.01 to 0.03 s, and my probe file ran in 0.27 s with two tests.

## For the author

- Which slice writes the note on the machine record when a second link replaces the first (I3), and whether step 4 ships without it.
- Whether the restart oracle (m1) is fixed with a stored secret or recorded as a residual in section 5.
- The plan's call 22 says -1 counts as closed; the code and Bun say otherwise (call 4); the plan text wants a recorded correction.

## Also seen

- `hello` is parsed twice, once in `runner-socket.ts:76` and again in `runner-hub.ts:158`, up to 2 MiB each; the socket could hand the parsed message to the hub, at the cost of a second entry point on `LinkEvents`.
- `perMessageDeflate` is left to Bun's default (false in 1.3.14's types); setting `perMessageDeflate: false` in `serve.ts` would keep a default change from opening compressed frames, whose inflated size would then matter (not verified how Bun bounds it).
- Bun's own protocol pings (`sendPings`, default true) and its 120 s `idleTimeout` run alongside the hub's 30 s and 90 s; harmless, since the hub's are shorter.
- `runnerUpgrade` accepts non-canonical base64url in the last nonce character (43 characters carry 258 bits for 256); harmless, the nonce is used as text.
- A frame from a replaced link that was already queued can still reach `events()` after the replacement (`act` checks `closed` only before it starts, then awaits `placedOn`); same machine, so harmless.
- `ServerIo.listen` in `src/api/setup.ts` and `main.ts` still take no handlers; O's, as the report says.
- A fresh worktree needs `bun install --frozen-lockfile`; I linked the slice worktree's `node_modules` into the scratch copy instead.

Counts: Blocking 0, Important 3, Minor 5
