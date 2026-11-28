# Recheck of `plan-step4-draft.md` after fix round 1

Rechecker: Opus 5.5, read-only, 2026-11-28.
Read: the plan (1036 lines, cited `plan:N`), `plan4-review-spec.md`, `plan4-review-build.md`, and code under `server-tasks/ts` at HEAD `b55a4b2` (an integrator is merging; the plan cites `95e3180`, and slice T's fix round `ab8406e` landed since).
Nothing was run that writes; no `claude`, `codex`, or `lodge add`.
Statements about Claude Code's or Codex's own behaviour are marked "verify" where they are recollection.

Counts: earlier Blocking and Important findings 30: closed 21, partly 9, open 0.
New findings: Blocking 2, Important 10, Minor 12.

## 1. Earlier findings

| Finding | Verdict | Plan line that closes it, or what is left |
|---|---|---|
| spec B1 argument injection | closed | plan:174-177 "local agents get the brief and every message on standard input ... `--cloud=<prompt>` ... after an end-of-options `--` ... starts with a fixed lodge line ... anchored pattern"; C1 tests plan:972. Codex pattern flaw is new m1. |
| spec B2 relay of agent text | partly | plan:198 "the actor is a person, the actor's name equals the message's `by`, and that person is the session's owner" closes the live path (checked: `approve` replays through `writeMessage` with the approving person's `w`, `held.ts:27-41`). The reconnect path `resend` has no predicate: new NB2. |
| spec B3 no person input | closed | plan:202 "one small form on the minimal page, person-only by cookie"; T's `page-reply` plan:927; K3 uses it plan:410. |
| spec R1 sessions start sessions | partly | plan:136 (fixed rule), plan:141-147 (bounds, never retried, tree stop, log, no starter-chosen fields). R1's rule carried "the agent kinds allowed"; the fixed rule lets a session start any kind: new NB1. Bounds race: new NI5. |
| spec I1 Codex sandbox | closed | plan:182 "`--sandbox` from `read-only` or `workspace-write` ... Codex runs `read-only` until then"; X plan:896-897. |
| spec I2 session widens the next | partly | plan:181 denies `.claude/**`, `.git/hooks/**`, `.lodge.toml`, `.codex/**`. The review asked `.git/**`; `.git/config` is left: new NI8. |
| spec I3 trust in print mode | closed | plan:168 "`add-project` ... is the act by which she trusts a folder"; R plan:678. |
| spec I4 frames vs machine | closed | plan:213 "must name a session placed on, or pending for, that machine; `started` must answer a pending `start`; `relayed` never exceeds ... never decreases". Conflicts with call 24 for cloud: new NI4. |
| spec I5 cloud ended by local paths | closed | plan:211 "cloud placements are not in the list and are not ended by it"; plan:226; C1 test plan:972 "the process exit is not reported as `exited`". |
| spec I6 cloud follow-ups, ID in prompt | closed | plan:223 (lodge line with session ID), plan:229 and P's `say.cloud` plan:487. |
| spec I7 lost start runs on | closed | plan:165 "the next `welcome` lists the sessions the server holds live ... the runner stops every local child not in it"; D plan:880. |
| spec I8 loopback impostor | partly | plan:124-127 closes the impostor (no token on the wire). The stored SHA-256 is now the key of both proofs, so a store read poses as the runner too, which section 5 omits (plan:129, :370): new NI3. |
| spec I9 agent text in first message | partly | plan:158 `seen` on the person's launch; A2-5 plan:97-98 for writers. `acceptStart` carries no `seen` (plan:796, :918): m5. |
| spec I10 manual sessions' message | closed | plan:236-238 "only a hook that knows it runs in a cloud session sends the message"; C2 test plan:986. Marker still K5's. |
| build H1-1 `start` item | closed | slice S plan:684-713: events, projection, `WaitingKind` `START` and `STARTED` with `key` cases, `start-dismiss`, `start-confirm`; item ID = event seq plan:692. |
| build H2-1 `listen` wiring | partly | H2 now lists `serve.ts`, `setup.ts`, `http.ts`, `main.ts` (plan:822); O lists `options.ts`, `world.ts`, `e2e/server.ts` (plan:904). `serverCommand` (`setup.ts:129`) is in neither in the wave that has the hub: new NI7. |
| build W0-1 wave 0 rules | closed | plan:443-453: table pin, empty front door, `confinedTree`, plant tests with path conditions, the new `Bun.Terminal` rule. Done wording m10. |
| build W0-2 fakes, knip, `PATH` | closed | plan:377-378 `[process.execPath, <path>]`, knip entry plan:445. |
| build L-1 pseudo-terminal | closed | plan:224, `terminal()` closes plan:600, `plain` plan:606, `finally` plan:391. |
| build L-2 groups, kill, children | closed | plan:189 `detached: true`; plan:596 "on the injected timer"; `children.ts` plan:384; fakes exit on stdin close, waits 1 s plan:380-382. |
| build L-3 framing, exits | partly | L tests plan:638 cover split, 300 KiB, half line, write after exit, two `say`s. "D: `exited` is sent once, after the last `reply`" is not in D: m8. |
| build H1-2 names, `heads.rev` | closed | plan:423 (no `session-`, all in `WORK_ITEM_EVENTS`, seam test per slice); G plan:770-771, S plan:710-712. |
| build S2-1 role vs session ID | closed | plan:88-89 A2-1. |
| build S2-2 duplicate cloud check | partly | plan:233 "C2 narrows that check, and adds none beside it". `SessionReply.session` is non-null though the cloud hook has no `LODGE_SESSION`, and F's sender (`main.ts`) is not in C2's files: m9. |
| build S2-3 smaller mismatches | partly | handles fixed (plan:67-68), `token: false` (plan:92), S for S2-7. `upTo` not taken, on a reason the merged tree no longer supports: new NI10. |
| build T-1 no human input | closed | plan:202, T plan:927. |
| build M-1 rate limit, route, `events.ts` | closed | plan:118 "needs no rate limit"; M's files plan:549 (http.ts branch before `:51-56`, `store/events.ts`, pins, one `machineOperation` call). |
| build R-1 grammar | closed | plan:251 call 29; `runner-help.test.ts` plan:643. |
| build R-2 `add-project` file check | closed | plan:664 `isFolder`, plan:663 "folder 0700". |
| build D-1 `Timers`, hot files | closed | `core/timers.ts` plan:511-515; splits plan:419. Naming slip m11. |

Spec minors N1 to N7 and build minors N-1 to N-7: all answered (N1 as F-9, plan:287-290; N2 plan:208; N3 plan:189; N4 plan:247; N5 plan:249; N6 plan:977; N7 plan:310; N-1 plan:178; N-2 R has no `serve`, W adds it plan:944; N-3 M2-3 plan:73-74; N-4 plan:585; N-5 plan:944; N-6 plan:217, :844; N-7 plan:674).
F verdicts all carried into section 4 (plan:259-298); K fences carried into section 6 (plan:399-413).

## 2. New findings

### Blocking

#### NB1 · Blocking · G, H1, O · a session may start any agent kind at once, including `cloud` and kinds wider than its own

Handles: plan:136 (the fixed rule names no kind), plan:769 ("a session actor ... on its own task or a child it created ... with `flag: true`", kind unchecked), LaunchRequest `agent` plan:786, O's agent `session-launch {project, task, agent, subject?}` plan:919, plan:226 ("`session-stop` ends only lodge's record, since the cloud has no stop").
What is wrong: the author's ruling (plan:149) holds acts that widen an agent's own rights and lets the rest act at once because they are reversible.
A prompt-injected `default`-mode Claude Code session (no Bash, no edits) can start, at once, a `cloud` session on a child task whose brief it wrote: that uploads the folder (as a bundle when it has no GitHub remote, cloud:43) to a VM with Bash and the environment's network, and it cannot be stopped.
A Codex `read-only` session can likewise start a `claude-code` session in `acceptEdits` when the config enables it, so it gains edit rights by proxy.
Both are widenings that act at once, and the cloud one is not reversible, so the "flagged, reversible there" premise of call 9 fails for them.
Smallest change: in `startRules`, a session actor may start at once only the agent kind of its own placement; any other kind gives `hold: true` (a `start` item with reason `held`), and `cloud` started by a session is always held; G tests "a claude-code session starting `cloud` is held" and "a codex session starting `claude-code` is held"; plan:136 and section 5 (plan:360) say so.

#### NB2 · Blocking · T · `resend` relays every message past `relayed`, without call 18's predicate

Handles: plan:935 ("`resend(machine)`: every placement on the machine with messages past `relayed`"), test plan:939 ("`resend` after `welcome` sends only what is past `relayed`"), plan:230 (cloud follow-ups "wait at the relay position and go when one connects", that is through `resend`), plan:207 (`relayed` is advanced only by relayed person messages).
What is wrong: the predicate lives in `afterPublish`; `resend` works from the stored thread, where the session's own replies and every agent reply sit past `relayed`, since only person messages advance it.
As written, each reconnect writes agent-written thread text (and the session's own replies) into the session as user turns, which is B2 on the second path, and for cloud sessions it is the normal path whenever no runner was online.
Smallest change: `resend` applies the same predicate to each stored message: its `by` is the session's owner (equivalent on stored messages, because an agent writing as a person is held, not published, `ts/src/app/threads.ts:191`), and nothing by the session itself; T tests "an agent reply and the session's own reply past `relayed` are not resent", and "a held message approved while the runner was offline is resent once".

### Important

#### NI1 · Important · P (wave 1) · `app/runner-proof.ts` cannot import `@noble/hashes`

Handles: plan:459-460 (`ts/src/app/runner-proof.ts`, "`@noble/hashes` ... for HMAC"); `.dependency-cruiser.cjs:70-74` rule `app-imports` refuses every npm dependency from `src/app/`; `tests/structure/calls.ts:16-24` bans `crypto` and `Bun` in the pure packages; `CORE_NPM = ["yaml", "@noble/hashes"]` (`tests/structure/table.ts:11`).
What is wrong: P fails depcruise as filed, and app has no other way to compute an HMAC.
Smallest change: `core/runner-proof.ts`, exported through `#core` (the proof is pure); the runner and `api` read it from there.

#### NI2 · Important · M (wave 1), R (wave 2) · two slices need another slice of their own wave

Handles: M "Consumes: ... P's `tokenKey`" plan:550 (both wave 1); R's `parseConfig` "refuses ... a mode outside `MODES`" plan:679 and Consumes "the literal lists repeated in the test until L merges, then imported" plan:644, while `MODES` is L's (`runner/agents.ts`, plan:625), same wave 2.
What is wrong: repeating the lists in R's test does not help R's production code, which needs `MODES` to refuse; M needs a key from P's function to fill `machineKey`.
Smallest change: `MODES` (data only) moves to P's `core/runner-messages.ts`, so R and L both import it from wave 1; M stores the token with the existing `hashSecret` (`ts/src/api/tokens.ts:6-8`), `machineKey` answers the hex-decoded hash, and P's test pins `tokenKey(t)` against a literal SHA-256 vector so the two agree at H2 without M consuming P.

#### NI3 · Important · P, M, H2, section 5 · the stored hash is now the credential of both sides

Handles: plan:125 (both proofs keyed by `SHA-256(token)`), plan:129 ("anyone with the store's hashes can pose as the server to her runners; that is already a compromised server"), plan:370, M's `machineKey` returning the key plan:566.
What is wrong: before the rewrite the stored SHA-256 was a verifier; now it is enough to compute the runner's `hello` proof too.
A read of the store (a backup, a copied database) therefore lets the reader connect as her machine, kick the real runner (plan:311), receive briefs and session tokens, and with a session token call `session-launch`, which reaches any other runner of hers: a read-only leak becomes a process start on her machine.
Section 5 names only the server half.
Smallest change: derive two keys on the runner, `kS = SHA-256("server" ‖ token)` and `kR = SHA-256("runner" ‖ token)`; the server stores `kS` and `SHA-256(kR)`; the server proves with `kS` as now; once the runner has checked it, `hello` carries `kR` itself (over TLS, and only after the server proved itself, so a loopback impostor never gets it), and the server compares its SHA-256. A leaked store then yields only the server's half.
(An Ed25519 key pair made at `register`, through WebCrypto in `runner` and `api`, is the alternative.)

#### NI4 · Important · H1, H2, T · a cloud follow-up sent through another runner can never be acknowledged

Handles: call 24 plan:229 ("any runner of hers can send it, after a restart too"); call 21 plan:213 ("`relayed` ... must name a session placed on, or pending for, that machine ... anything else is dropped"); `HubEvents.placedOn(machine, session)` plan:536; the placement's `machine` is the starting one (plan:726).
What is wrong: when the cloud session's starting runner is offline, T sends the `say` to another of her runners; that runner's `relayed` names a session not placed on it, so the hub drops it, `relayed` never advances, and every later `resend` sends the same follow-up into the cloud session again.
The runner's own duplicate guard (plan:208) is in memory, so it does not help across runners or restarts.
Smallest change: the hub records, per session, the machine each `say` went to; for a cloud placement, `relayed` is accepted from that machine (and `placedOn` answers true for it); H2 and H1 test "a cloud follow-up through a second runner advances `relayed` once".

#### NI5 · Important · G, H1, D · the per-root limits race, and the runner does not re-check them

Handles: `launch` order plan:814 (`mayStart` reads `counts`, then `startRun`, then `place`, each awaited); `counts` plan:745; the `Start` frame plan:325-334 and plan:473-482 (only `starter`, "for the log").
What is wrong: two `session-launch` calls from one session (or from siblings under one root) interleave at the awaits, both read 3 live, and both start: 5 live, and the total of 10 overshoots the same way.
The runner cannot catch it: it sees no depth or root and enforces only its machine limit (default 2) and one session per folder.
Smallest change: `dispatcher` serialises `launch` per root task (one promise chain keyed by root, the server being one process), with a test that fires two launches at 3 live and gets one `started` and one refusal; the `Start` frame gains `depth`, and the runner refuses a `depth` above 2 and logs root and depth (a tripwire only, since the server supplies the value).

#### NI6 · Important · G (wave 2) · a placement has no end, but the rules read "live" placements

Handles: `Placement` plan:723-735 (no state), `Placements` plan:736-746 (`place`, `cloudId`, `relayedUpTo`, no end); "a session actor ... whose placement exists and is live" plan:769; `counts ... live` plan:745; `liveOn` plan:742; G's Consumes plan:718 (A2-1, A2-3, M2-1, M2-2; not A2-2).
What is wrong: liveness lives in step 2's `runs` (`run-ended`, A2-2), which G does not consume, so the G builder must invent where "live" comes from, and H1's `endRun` paths do not touch placements.
Smallest change: G consumes A2-2 and defines live as "the run is not ended" (a join on `runs` in `store/placements.ts`), named in G's Consumes and tested ("an ended run's placement is not live and does not count").

#### NI7 · Important · H2 (wave 3), O (wave 4) · `serverCommand` is wired by neither slice

Handles: `ts/src/api/setup.ts:12-16` (`ServerIo.listen(fetch, host, port)`) and `:129` (`await io.listen(handler(options), host, port)`); H2 changes `ServerIo.listen`'s type (plan:822); O builds the hub in `main.ts` and adds `ApiOptions.runners` (plan:904, :915) but does not list `setup.ts`.
What is wrong: in wave 3 the hub does not exist in `ApiOptions`, so H2's new `listen` type has nothing to receive from `serverCommand`; in wave 4 the code that must build `runnerSocket` from `options.runners` and pass it to `io.listen` is `serverCommand`, in a file O does not list.
Smallest change: H2 makes the `websocket` handlers an optional argument of `listen` and leaves `serverCommand` passing none; O adds `ts/src/api/setup.ts` (`serverCommand` builds `runnerSocket(runners.hub, accounts, random)` when `options.runners` is set) to its files.

#### NI8 · Important · L, call 15 · the deny list leaves `.git/config` writable

Handles: plan:181 and `DENIED_PATHS` plan:626 (`.git/hooks/**` only); `spec-review` I2 fix ("`.git/**`").
What is wrong: `.git/config` can set `core.fsmonitor` or `core.hooksPath`, which run a command on every `git status` in that folder (her shell prompt, her editor, her next session), the same persistence `.git/hooks/` was denied for.
Project `.mcp.json` is a second candidate if print mode starts project MCP servers without asking (verify in K3).
Also verify in K3 whether `acceptEdits` auto-approves file-moving Bash commands, which would write the denied paths without `Edit` or `Write`.
Smallest change: `DENIED_PATHS` gets `.git/**` (as the review asked) and `.mcp.json`; K3's list gains the two verifications.

#### NI9 · Important · L, section 5 · a session can read the machine token

Handles: section 5 plan:362 ("the config is 0600 in a 0700 folder"); call 28 plan:247; Codex `read-only` plan:182.
What is wrong: 0600 binds other users; sessions run as her.
Claude Code's read tools need no approval (verify in K3), and Codex's `read-only` sandbox reads the whole disk, so a prompt-injected session can read `runner.json` and post the token in its reply, which every project-token holder (each cloud session) then reads; with it they pose as the runner (plan:310), and via NI3's chain reach `session-launch`.
Smallest change: `DENIED_PATHS` gains a `Read` deny on the runner's config folder (the resolved `configPath`), passed in `--disallowedTools`; section 5 states that Codex can still read it, and F-7's cost line names it.

#### NI10 · Important · G, T · the relay position: the reason for not taking `build-review` S2-3 no longer holds

Handles: plan:207 ("a message has no event sequence of its own"), plan:1033; at HEAD `b55a4b2` the `work_threads` row keeps `cursors`, one event seq per message, set to the seq of the event that added it (`ts/src/store/work-thread-events.ts:23-31`, schema `work_threads(... cursors text not null, session text, options text ...)`), from `ab8406e` (slice T's fix round, after the plan's `95e3180`).
What is wrong: each message now has an event sequence, the same kind of cursor step 2's `lodge session messages` reads (A2-6), so the plan keeps two positions for one thread on a stale premise; the index is also not stable, since the apply truncates cursors to the event's message count (`:27-30`).
M2-4 (plan:75-77) is stale in the same way, and the new `session` column may already be the opening session call 17 needs.
Smallest change: `upTo` and `Placement.relayed` are the message's cursor (event seq); `AfterPublish` passes it; M2-4 is rewritten from the merged tree, and the preflight checks the `session` column against call 17.

### Minor

- **m1 · X · `CODEX_THREAD` admits a leading `-`.** `/^[0-9a-f-]{36}$/` (plan:177, :891) matches 36 dashes, while X's test says a leading `-` is refused (plan:897). Use the UUID shape `^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$`.
- **m2 · P, C1 · the cloud argument can exceed the kernel's per-argument limit.** `CLOUD_BRIEF_LIMIT = 100 * 1024` (plan:468) is checked on a JS string; Linux caps one argument at 128 KiB of bytes (`MAX_ARG_STRLEN`), so 100 K three-byte characters give `E2BIG`. Measure UTF-8 bytes and keep `--cloud=`, the lodge line, and the brief under 128 KiB together.
- **m3 · H2, call 5 · unknown machine: random proof or 401?** Call 5 sends "a challenge with a random proof, so the answer tells nothing" (plan:126); H2 answers "401 with no body for ... an unknown machine" at the upgrade (plan:843, test plan:845). Pick one; the 401 is an oracle for machine IDs.
- **m4 · G · two definitions of root.** Call 8: "the task of the person's start at the top of the chain" (plan:142); G: "root the task's own plan or itself" (plan:769). With the second, sibling tasks of one plan share one budget of 4 and 10.
- **m5 · H1, O · `acceptStart` carries no `seen`, and its attribution is unstated.** `acceptStart(actor, project, item)` (plan:796) and `start-accept {project, item}` (plan:918) launch on the brief as it is at acceptance (I9 again for waiting starts); nor does the plan say whether the launch keeps the asking session's starter, parent, root, and depth, or becomes the person's at depth 0 with a fresh budget.
- **m6 · H1 · a session that ends by exit or `welcome` leaves its start items open.** Call 8 says "ending a session dismisses the waiting starts it asked for" (plan:145); only `stop` closes them (plan:815).
- **m7 · W · the in-process e2e may need T.** "from launch to a relayed reply to stop" (plan:953): if "relayed" means a person message relayed in, it needs T, the same wave; say it uses H1's `reply` path only.
- **m8 · D · `exited` once, after the last `reply` (`build-review` L-3) is not in D's text or tests** (plan:880-881).
- **m9 · C2 · `SessionReply.session` is a `string`** (plan:982), but the cloud hook has no `LODGE_SESSION` and maps by `claudeSession` (plan:236); make it absent or nullable, and add F's sender in `main.ts` to C2's files for the new kind.
- **m10 · wave 0 Done** (plan:453) "each plant test's refused case fails on the old rules" holds only for the new refusals (`Bun.Terminal`, `new WebSocket`, the literals); for spawning and file access the old rules already refuse `daemon.ts`, and it is the allowed case in `spawn.ts` and `config-file.ts` that fails on them.
- **m11 · section 7 names `api/runner-relay.ts`** (plan:419) for T, which builds `app/relay.ts` (plan:927).
- **m12 · call 13 · one live session per folder makes session-started local sessions `busy` with one mapped folder** (plan:169): a session occupies the project's only folder, so its child is refused unless she maps a second one; say so in F-5's cost line.

## 3. Wave 0 against the structure tests

Probably passes as written.
`build-review` W0-1's trial (bun 1.3.14) found only `table.test.ts`'s literal pin failing with an empty `src/runner/index.ts`; wave 0 now edits that pin (plan:443), keeps the front door empty (plan:444), and adds `#runner` to `confinedTree` (plan:444; the plant at `tests/structure/imports.test.ts:103-117`).
The path conditions are buildable: `calls.ts`'s visitor already has `path` (`tests/structure/calls.ts:74-98`, e.g. `path !== "src/core/check-state.ts"`).
`new WebSocket` is refused today only in `store` and `git` (`calls.ts`, "sockets outside api"), so confining it in `runner` is a new rule, as the plan treats it.
Two things to verify, not run here: knip with `"tests/fixtures/*.ts"` in `entry` while `tests/fixtures/` does not exist (it does not at HEAD) may print a configuration hint, and `knip.json` has `includeEntryExports: true`, so `children.ts`'s exports (wave 2) must each have a reader; and m10's Done wording.
The structure failure in the plan is wave 1's, not wave 0's: NI1.

## 4. Also seen

- `detached: true` children outlive a runner killed by SIGKILL; the fakes exit on stdin close, and whether real `claude -p --input-format stream-json` exits on stdin EOF is worth adding to K3.
- P parses `started.cloud` from the runner; the plan states `CLOUD_ID` for `say.cloud` only (plan:544); the server should check `started.cloud` against it too.
- The `starts` setting (`run-starts-setting`, `store/starts-settings.ts`, plan:717, :755) is a second per-project settings store beside `project_settings` (`ts/src/store/schema.ts`); one store would do.
- Whether `claude --cloud` runs the folder's local hooks before handing off is unknown; K5 could look, since the start runs in her folder.
- Cloud placements end only by `session-stop` (plan:226), so they count as live toward 4 per root until she stops them.
- The server's `challenge` answers an HMAC under the machine key for any runner nonce before the runner proves anything; safe because the runner's endpoint is TLS or a loopback port the server holds, worth one line in section 5.
- `page.js` (264 lines) grows in M, O, T, and C2; the size rule counts only `.ts` (`tests/structure/calls.ts:6-15`), so it is no check failure, only a long file.
- Step 2's call 10 still says a session token "cannot start sessions" (`step2:76`); consistent with A2-3's step 2 answer, and G widens it.
- S's Done (plan:713) lists items on the page; `page.js:182` already draws waiting items generically, so S needs no page edit; the buttons are O's.
