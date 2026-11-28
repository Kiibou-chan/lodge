# Second recheck of `plan-step4-draft.md` after fix round 2

Rechecker: Opus 5.5, read-only, 2026-11-28.
Read: the plan (1138 lines, cited `plan:N`), `plan4-recheck.md` (cited `recheck`), and code under `server-tasks/ts` at 96c58f8 (`api/tokens.ts`, `app/threads.ts`, `app/held.ts`, `store/work-thread-events.ts`, `tests/structure/table.ts`).
Nothing written but this file; no `claude`, `codex`, or `lodge add`.
Scope as dispatched: the earlier findings' status, what round 2 newly wrote (keys, start rule, relay cursor and resend, per-root serialisation), and wave independence.
Claims about Claude Code's own behaviour are marked "verify" where they are recollection.

Counts: earlier findings checked 21 (NB1, NB2, NI1 to NI10, nine partly closed): closed 20, partly 1 (NI4), open 0.
New findings: Blocking 0, Important 2, Minor 8.

## 1. Earlier findings

| Finding | Verdict | Plan line |
|---|---|---|
| NB1 any kind at once | closed | plan:820 (`hold: false` only for own kind, `modeRank` not above, `starts` at-once; `cloud` always held), tests plan:825, runner `mode-off` plan:937, :363. Same kind on another machine is new NN1. |
| NB2 `resend` without predicate | closed | plan:217, `resend` contract plan:993, tests plan:998. Checked: an agent with `by` a person is held, never published (`app/threads.ts:191-192`, `s.people.has(by) && w.actor.kind === "agent"`), and a person actor must equal `by` (`:163-164`), so `by === owner` on stored messages is equivalent. Cloud placements not reached by `resend`: NN2. |
| NI1 `@noble/hashes` in `app` | closed | plan:482-483, :549-554 (`core/runner-proof.ts`); `CORE_NPM` has it (`tests/structure/table.ts:11`); M takes `hashSecret` injected (plan:612). |
| NI2 same-wave dependencies | closed | M consumes not P (plan:590), R takes `MODES` from P (plan:688), `MODES` in `core/runner-modes.ts` (plan:489). Vector agreement between P and M: m-a. |
| NI3 stored hash is both credentials | closed | plan:127-131, :549-552, M plan:618, D plan:937. The stored material alone cannot pose as a runner; with a server position it can, m-b. |
| NI4 cloud follow-up through another runner | partly | Acknowledgement fixed: hub records the last `say`'s machine (plan:571, :878, :900, test :902), call 21 plan:223. Nobody sends through the second runner: NN2. |
| NI5 per-root race | closed | plan:150, :868, test :873; `depth` tripwire plan:355, :937. Key and gaps: m-c, m-d. |
| NI6 placements have no end | closed | plan:762, :822, test :825. |
| NI7 `serverCommand` unwired | closed | H2 plan:878 (optional handlers, `serverCommand` passes none), O plan:961, test :977. |
| NI8 `.git/config` | closed | plan:189, `DENIED_WRITES` plan:669, K3 plan:433. |
| NI9 session reads machine token | closed | `Read` deny plan:189, :670, :682; plan:259, F-12 plan:310-315. Path form and the `Write` side: m-e. |
| NI10 relay position | closed | plan:76-78, :216, :775, :989, :997; preflight plan:1050. Checked: cursors are kept by index and padded with the new event's seq (`store/work-thread-events.ts:27-31`); `session` is set on insert only, `doUpdateSet(values)` excludes it (`:41-46`), so it is the opening write's. |
| spec B2 | closed | via NB2 (plan:206-208, :217). |
| spec R1 | closed | via NB1 and NI5 (plan:140-155). |
| spec I2 | closed | via NI8. |
| spec I8 | closed | via NI3 (plan:125-133). |
| spec I9 | closed | `acceptStart(…, seen)` plan:850, :869, O `start-accept {…, seen}` plan:975. |
| build H2-1 | closed | via NI7. |
| build L-3 | closed | D plan:937, test :938. |
| build S2-2 | closed | `SessionReply` without session plan:1041, F's sender in `main.ts` plan:1036. |
| build S2-3 | closed | via NI10. |

## 2. New findings

### Important

#### NN1 · Important · G (call 7) · "same kind, same or narrower mode" is not "no wider rights" across machines and folders

Handles: G plan:820 (compares kind and `modeRank` only), plan:823 (the machine is any online runner of the assignee with the kind, plan:809); plan:370 "a session's permissions are what its folder's settings and the mode allow"; plan:175-177 (each runner maps its own folders); plan:142 (the author's rule holds acts that widen an agent's own rights).
What is wrong: a `default` Claude Code session on her laptop can start, at once, a `default` Claude Code session on her second machine, whose mapped folder's `.claude/settings.json` may allow Bash patterns, carry hooks, or point at another checkout; mode equality says nothing about that.
The same holds on one machine between two folders mapped for one project, though she mapped both herself.
Smallest change: at once additionally requires that the target runs on the starter's own placement machine; G picks that machine when it is online with the kind and the same mode, and holds otherwise; test "a same-kind same-mode start whose only online runner is another machine is held"; F-5's cost line names that two folders of one project on one machine are taken as equal in rights.

#### NN2 · Important · T (calls 20, 24) · cloud follow-ups go only to the starting machine, so "any runner of hers" is not built

Handles: call 24 plan:239-240 ("any runner of hers can send it, after a restart too"; "go … when one connects"); T's `relaying(hub, placements, threads, owner)` plan:990 (no choice of runner); `resend(machine)` "per live placement on the machine" plan:993; `Placement.machine` is the starting machine (plan:770); `liveOn(machine)` plan:787; H2 tests a second runner's `relayed` (plan:902) that T never produces.
What is wrong: when the laptop that started a cloud session is offline, the live path calls `hub.say(placement.machine, …)`, which answers false, and when her second machine connects, `resend(that machine)` iterates its placements, which do not include that cloud session; her follow-up waits until the laptop returns.
Smallest change: T, for a cloud placement, sends through the starting machine if online, else through any `hub.online(owner)` machine whose `agents` has `cloud`; `resend(machine)` also covers every live cloud placement of the machine's person past `relayed`; T tests "a cloud follow-up with the starting runner offline goes through another online runner" and "a second runner connecting resends a waiting cloud follow-up".

### Minor

- **m-a · P, M (wave 1) · the shared key vectors are named but not given.**
  P's `keyCheck` "hex SHA-256 of the runner key" (plan:552) can be read as over the 32 bytes or over the hex text; M fixes the text form through `hashSecret` (plan:618; `api/tokens.ts:6-8` hashes the UTF-8 string). Each builder writes "the same vectors" (plan:584, :621) independently, so both tests can pass on different constructions and the mismatch surfaces at H2 or K2.
  Smallest change: state "every hash and HMAC is over the UTF-8 bytes of the text, keys as lowercase hex text" and put one vector in the plan; for the token `lodgem_testvector`: `kS = 1127704d04d363821f861ed6154be4a224b10d394b432f2598424ebcfffcf398`, `kR = 427f06bfc28e129eae0b0ce7590af9d99407674cc1ae3eeedd8fdfba34b9270a`, check `= 5e6f3b47e903f0f65341039849765545a897c3f0c021768309389b91597700bf`, `proof(kS, "AAAA") = 1e9c429fea759a15cff2992586306efea987dfcdbf36cc58d54465a8961feb07` (computed with Python's `hashlib`/`hmac` under that reading).
- **m-b · call 5, section 5 · the random proof is an oracle by repetition, and "not enough to pose as a runner" needs a qualifier.**
  A random proof per connection differs on two connects with the same `Lodge-Nonce`, while a known machine's HMAC repeats (plan:129, :893), so two connects tell known from unknown or revoked; the close after `hello` is also not pinned to one code and reason for both cases (plan:899).
  Separately, `kR` is a static bearer value: whoever holds a store copy and can be the runner's endpoint once (a loopback port while the server is down, plan:130) passes the runner's check with `kS` and receives `kR`, after which it poses as the runner; plan:131 and :335 say flatly that the copy is not enough.
  Smallest change: the unknown-machine proof is `HMAC(s, machine ‖ nonce)` with a per-process random `s`, and H2 tests two connects with one nonce give equal proofs and one close code and reason for wrong key, unknown, and revoked; plan:131 and :335 add "unless the reader can also take the runner's endpoint once, as a compromised server can".
- **m-c · H1 · the per-root chain's key is not stated, and `acceptStart` is outside it.**
  The chain is "per root task" (plan:868) but the root is computed by `mayStart` inside the chain; keyed by `request.task`, a session's starts on two children escape serialisation. `acceptStart` re-runs the limits (plan:869) outside the chain, so it races a `launch`.
  Smallest change: key = the request's task for the person, the starting session's placement `root` (read first) for a session; `acceptStart` runs in the same chain; one test of `acceptStart` and `launch` together at 3 live.
- **m-d · H1, H2 · `hub.start` has no timeout, so one silent runner blocks a root's chain.**
  `start` answers only `started`, `refused`, or `lost` on close (plan:564-567, :901); a runner that keeps answering pings but never `started` holds every later launch under that root, the person's included. Held starts are also unbounded: `counts` reads placements (plan:790), so a session can fill her list with `held` items until she stops it.
  Smallest change: `start` answers `lost` after 90 seconds on `Timers` (above the runner's 60-second cloud wait); open `start` items of one starter count toward its root's total.
- **m-e · L, call 15 · the `Read` deny's path form, and no `Write` deny on the config folder or `~/.claude`.**
  Claude Code's permission rules read `/path` relative to the settings file and `//path` as absolute (recollection, verify in K3), so `Read(~/.config/lodge/**)` may deny nothing; `deniedTools(configFolder)` (plan:670) does not fix the form. `DENIED_WRITES` are folder-relative (plan:669), so `Edit`/`Write` on `runner.json` (an `executable` there is a command run at the next start) and on `~/.claude/settings.json` (hooks for every session) rest on `acceptEdits` approving writes only under the working folder (recollection, verify in K3).
  Smallest change: the deny list carries the config folder for `Edit`, `Write`, and `Read` and `~/.claude/**` for `Edit` and `Write`, in the absolute form K3 confirms; L's test pins the form.
- **m-f · P, G · a mode outside `MODES` ranks -1, which `modeRank(target) ≤ modeRank(own)` reads as narrowest.**
  P's tests do not refuse a `hello.agents` mode outside `MODES` for its kind (plan:584), and G's comparison (plan:820) lets a target ranked -1 act at once.
  Smallest change: P refuses such a `hello`; G holds whenever either rank is -1; one test each.
- **m-g · H1 · `acceptStart` must rebuild the asking session's `Actor`, which the item does not hold.**
  `mayStart` takes an `Actor` (plan:814), A2-1's is `agent(role, { id, task })` (plan:90), and `StartItem` keeps only `starter` (plan:740); H1 needs the role from A2-2's run record. Name that read in H1's Consumes.
- **m-h · T · two quick person messages can lose the first.**
  `afterPublish` sends one message per publish (plan:997), and the daemon drops a `say` whose position is not above the last delivered (plan:218, :937); two publishes whose `afterPublish` awaits finish out of order send cursor 11 before 10, and 10 is dropped and below `relayed`, so `resend` never sends it.
  Smallest change: one relay chain per placement that, on each trigger, sends every predicate-passing message past the last sent, so the live path and `resend` are one function.

## 3. Wave independence

Holds after `MODES` moved into P.
Wave 1: M consumes no P (plan:590); the only shared thing is the vector literal (m-a).
Wave 2: L, R, S, and G consume only P and M; shared files are `runner/index.ts` (L, R, front door), migrations, and `WORK_ITEM_EVENTS` (S, G), all allowed by plan:451; R alone edits `main.ts`.
Wave 3: H1 (G, S, P), H2 (P, M), D (P, L, R), X (L) consume earlier waves only; X's one line is in L's `agents.ts`, which no wave 3 slice edits; H2 alone edits `main.ts`.
Wave 4 O alone; wave 5 T (`main.ts`, `world.ts`, `page.js`) and W (`runner/` only) share no file; wave 6 C1 edits W's `serve.ts`, C2 edits `main.ts` and `command.ts`, disjoint.
NN2's fix stays inside T; NN1's inside G; m-c, m-d, m-g inside H1 and H2.

## 4. Also seen

- A start she accepted in a wider mode (plan:869) lets that child start same-kind children at once in its wider mode; consistent with the rule, but the rule now reads "her approval of one widens its descendants"; worth one line in F-5.
- If B's actor for a project token naming a live cloud session (A2-4) has the A2-1 shape, `mayStart` cannot tell it from a session token; O refuses project tokens at the operation (plan:976), and G's test plan:825 needs the actor to carry the token kind; the preflight should check A2-4's actor shape.
- The hub's "machine of the last `say`" is in memory (plan:878); after a server restart a cloud `relayed` from the earlier runner is dropped and the follow-up resent, within call 20's stated at-least-once.

Model: Opus 5.5.
