# Step 4, slice C1 review: cloud start and follow-up

Counts: Critical 0, Important 4, Minor 6.

Reviewer: Claude Opus 5.5, one reviewer, no subagents.
Branch `server-runner-c1` at 0252e47 against `server-runner` at 5fe94ec (`git diff 5fe94ec...0252e47`), read-only.
Probes ran in a detached scratch worktree of 0252e47 with the review worktree's `node_modules` linked, each bounded by `timeout` and `systemd-run --user --scope -p MemoryMax=2G`; the worktree is removed.
The cloud forms themselves are not judged, as the dispatch asks; only that they sit in `ts/src/runner/cloud-forms.ts` and fail closed.

## Verdict

Merge after fixes: I1 and I2 in this slice, I3 in `cloud-forms.ts` and `agent-cloud.ts` (a few lines), I4 in this slice or as a named follow-up on T's `relay.ts`.
The rest can be parked as Minors.
The unverified forms do sit in one module (`cloud-forms.ts:1-43`), and every wrong form I could construct fails closed (no ID read, `declined`), with one exception noted in M4.

## Important

### I1 · A say declined behind an earlier decline is lost once the earlier one goes, and `relayed` passes it

`ts/src/runner/cloud-says.ts:49-53` (line 50) keeps only the lowest declined position (`missed = Math.min(missed ?? upTo, upTo)`), and `cloud-says.ts:81` clears it when that one position is delivered.
A higher position declined meanwhile (by the eight-waiting bound at `cloud-says.ts:100-103`) is forgotten, so a later say passes the `upTo > entry.missed` check at `cloud-says.ts:58` and is answered `relayed`, which moves the server's position past the lost one for good (`relay.ts` resends only after `placement.relayed`).
Case, run as a probe through the daemon with a controllable fake `CloudAgent`: say 1 fails and is declined; the server's resend burst brings 1 to 9; 9 is declined (eight waiting); 1 then succeeds (`missed` back to null); 10 arrives in the same burst and is accepted; 2 to 8 and 10 succeed.
Probe output: texts sent `1 1 2 3 4 5 6 7 8 10`, answers ending `relayed 8`, `relayed 10`; message 9 never reaches the cloud and the server never resends it.
The window is one follow-up finishing between two frames of one burst, so it is rare, but the loss is silent and permanent, the one outcome the bookkeeping exists to prevent.
Fix: keep the declined positions not yet delivered as a small sorted set (`missed: number[]`), decline in `deliver` any `upTo` above its least element, and on success remove only `upTo`; add the probe's sequence as a test, seen failing first.

### I2 · Follow-ups have no bound across sessions: one `claude` process per session, all at once, and the 256 cap does not hold

`cloud-says.ts:36-47` creates an entry per session and `cloud-says.ts:106-111` starts its queue at once; nothing bounds how many sessions' follow-ups run together, and the eviction at `cloud-says.ts:40-44` skips every entry with `waiting > 0`, so when all are busy the map grows past 256 without limit.
Case, probe: 400 `say` frames for 400 distinct sessions; 324 follow-up calls were in flight together (each a real `claude -p --cloud` process in `serve`), and the map held them all.
Who sends that: a compromised server (plan section 5 lists the runner's session limit among what bounds it, and follow-ups bypass it), and, without any attacker, her own runner after a reconnect, since `relay.resend` (`ts/src/app/relay.ts:148-166`) triggers every live cloud placement of hers and cloud placements never end on their own (see "For the author").
Fix: one runner-wide cap on follow-ups running at once (the config's `limit`, or a constant such as 2), extra says declined; in `of`, when 256 entries are all busy, decline the say instead of adding an entry; one test each.

### I3 · The `View:` pattern accepts any host and takes the last `/session_…` in the URL, so echoed prompt text can choose the cloud ID

`ts/src/runner/cloud-forms.ts:8`: `^View:\s+https:\/\/\S+\/(session_[A-Za-z0-9]+)(?:[?#]\S*)?$`, and `agent-cloud.ts:48` keeps the first match.
Probe results of `cloudIdOf`: `View: https://evil.example/x/session_01Forged` gives `session_01Forged`; `View: https://a/b/session_01x?q=View:%20https://e/session_02y` gives `session_02y`, since the greedy `\S+` backtracks to the last `/session_` before the end or a `?`.
The brief's supplied lines start with `| ` (`ts/src/app/brief-text.ts:4-5`, `:41`), so an echoed brief line cannot start with `View:` as written; but the start runs in an 80 by 24 pseudo-terminal (probe: `stty size` gives `24 80`), and if the CLI echoes the prompt or a title made from it with word wrapping, an agent-written task title of up to 500 characters can be padded so a wrapped line begins `View: https://…/session_<chosen>`.
That line comes before the real one (the fake's own order, `agent-cloud.test.ts:113`, prints the session title first), so the runner answers `started` with the chosen ID, the server places it, her page replies go as follow-ups to that cloud session, and the real one is unmanaged.
Whether the real CLI echoes the prompt is unverified; nothing in the coordinator's K5 steps in the builder's report looks for it.
Fix: pin the form to the real address in `cloud-forms.ts` (`^View:\s+https:\/\/claude\.ai\/code\/(session_[A-Za-z0-9]{1,64})(?:[?#]\S*)?$`, corrected at K5 if the host differs), and in `agent-cloud.ts` ignore a `View:` line whose ID occurs in the prompt (`prompt.includes(id)`); add "does the start echo the prompt or a title from it" to K5 step 1.

### I4 · A declined cloud say waits until she writes again or the runner reconnects

The server's `declined` only clears `chain.sent` (`ts/src/app/relay.ts:170-178`); nothing resends until the next `afterPublish`, `restart`, or `welcomed` (`ts/src/api/runners.ts:103-119`), and `answered` runs only on a `reply` frame, which a cloud session never sends to the runner.
For a local session a decline is followed by a turn's reply, which triggers the resend; for a cloud session it is not.
Case: her last page reply's follow-up takes over 60 s (call 9) or the CLI fails once; it is declined, and it stays undelivered with no sign on the page until she writes another message or the runner's link drops.
The builder's call 8 says "retried at each server trigger", true, but the cost of a single transient failure is an indefinitely held message.
Fix, smallest: in `cloud-says.ts`, when a follow-up itself fails (not the eight-waiting bound), retry it once after a fixed back-off before declining; or in `relay.ts`, schedule one trigger on a cloud `declined`.
Either is a few lines; the first stays in this slice.

## Minor

### M1 · A start or follow-up stopped on its 60 s wait or on the trust question is not awaited, so `stopAll` can return with it alive

`agent-cloud.ts:38` stops a `late` or `stop` child with `void child.stop()`; `cloud-start.ts:86-89` and `cloud-says.ts:112-115` await only the already settled promise.
`serve.ts` then calls `timers.cancelAll()` after `stopAll` (`ts/src/runner/serve.ts:98-100`), which cancels the spawner's SIGKILL poll (`spawn.ts:136-144`).
Case: a follow-up times out, and within the next 10 s she stops the runner; a process that ignores SIGTERM survives in its own group (`detached: true`), after the runner has exited.
The same holds for the group SIGTERM sent on a normal exit (`spawn.ts:152-157`), which nothing awaits for cloud children.
The comment at `daemon.ts:252-253` ("the process of each cloud start and follow-up, is gone or has had SIGKILL when this resolves") is therefore not true for these cases.
Verified by reading, not run.
Fix: `await child.stop()` for `late` and `stop` too (the answer waits at most the 10 s kill window, usually milliseconds), with `cloud-start.ts`'s backstop `WAIT` raised from 70 to 75 s so the two waits cannot meet.

### M2 · Follow-ups run with the runner's config folder, which holds the machine token, as their working folder

`start.ts:161-168` (`followUpRun`) gives `configFolder`, the folder of `runner.json`, which call 15 denies to Read for every local session for that reason.
If the follow-up form is wrong in a way the CLI accepts (for example `-p` honoured and `--cloud <id>` not taken as a follow-up), the result is a local print-mode turn in that folder with none of call 15's denies, where Read of the current folder needs no permission; the answer would fail `followUpAnswered` and be declined, but the turn would already have run beside the token.
The text is hers (call 18), so this needs a wrong form and an instruction in her own words; that is why it is Minor.
Fix: run follow-ups in an empty folder of the runner's own (created at 0700 under the state or cache folder), not the config folder; K5 step 5 then checks that folder.

### M3 · The oversize-message sentence is a second implementation of the relay's

`cloud-says.ts:22-27` (`fitted`) repeats `relay.ts:60-72` with another limit and other words ("a message sent to a cloud session holds at most 120 KiB" against "a message sent to a session holds at most 256 KiB").
One job, two implementations, against the plan's one-implementation rule (common brief, angle 2).
Fix: one function in `core` taking the limit and the noun, used by both.

### M4 · Two properties of the start are untested: the first `View:` line wins, and a trust line after the ID is ignored

Mutations run in the scratch worktree: `seen.cloud ??= cloudIdOf(line)` changed to keep the last ID, and the trust check made to apply after an ID was read; all 14 tests of `agent-cloud.test.ts` still passed under each.
Both are what stands between forged output and the answer (I3).
Fix: two short tests in `agent-cloud.test.ts` on the `MemoryChild`, each seen failing under the mutation above.

### M5 · `LODGE_SESSION` is set on the local cloud launcher and follow-up for no reader

`cloud-start.ts:62` and `cloud-says.ts:67` pass `sessionEnv(env, session, null)`, which sets `LODGE_SESSION`; C2's own note says the cloud side has no `LODGE_SESSION`, so the variable reaches only the local `claude` process and any hook it runs.
If the launcher runs her `~/.claude/settings.json` hooks (lodge's own hook among them) in the project folder, that hook sees a lodge session ID with no token; what it then does is C2's ground, and untested here.
Fix: either drop `LODGE_SESSION` for cloud processes (a `sessionEnv` variant without it), or add "does `claude --cloud=` or `claude -p --cloud` run local hooks" to K5.

### M6 · The cloud-says map is not least-recently-used, unlike the relay's

`of` (`cloud-says.ts:36-47`) never moves a used entry to the end, so at 256 the oldest-created idle session is forgotten even if it was used a moment ago; `relay.ts:77-88` (`chainOf`) does delete and set to refresh.
Cost: after eviction a resent position at or below its last delivered one is sent again instead of answered `relayed`, a duplicate in the cloud; rare, since the server resends only past `placement.relayed`.
Fix: delete and set on each use, as `chainOf` does.

## The builder's calls

1. Forms in `cloud-forms.ts`: sound; all five forms are there and nowhere else (`plain` and line splitting are shared, rightly).
2. `CloudCall`: sound.
3. `sessionEnv(env, session, null)`: sound as to the token and `LODGE_` variables; see M5 for `LODGE_SESSION`, and "Also seen" for which git variables are in fact stripped.
4. Config folder as follow-up cwd: unsound as chosen; see M2.
5. No task in the follow-up line: sound.
6. `--session r-x` in the cloud line: sound; the flag exists (`ts/src/cli/grammar-sessions.ts:24`).
7. Over 120 KiB replaced by a sentence: sound in effect; see M3 for the duplicate implementation.
8. Queueing and declines: unsound in two places, I1 and I2; the "retried at each trigger" cost is larger than stated, I4.
9. 60 s then declined: sound, with the duplicate cost stated.
10. A say on a runner without cloud declined: sound; `relay.ts:93` routes only to machines whose hello offers cloud.
11. `stopAll` waits: sound for the abort path, incomplete for `late` and `stop`, M1.
12. Aborted start keeps its ID: sound.
13. Trust pattern a guess: sound, fails closed (60 s, `no-cloud-id`); a brief echo containing "do you trust" would refuse with the wrong reason, harmless.
14. Answered at end of output or 60 s: sound.
15. `relayed` only on exit 0 and `ok: true`: sound.
16. Pipe for follow-ups: sound pending K5.
17. Earlier rulings kept: no change here.

None needs the author except as listed under "For the author".

## Answers to the dispatch's questions

1. Argument injection: a prompt or text starting with `-` stays inside `--cloud=` or after `--` (tests at `agent-cloud.test.ts:58-73`, and the real terminal test with `-lodge…`); newlines stay inside the one argument; a cloud ID with a space, newline, leading `-`, or path characters fails `CLOUD_ID` (`^session_[A-Za-z0-9]{1,64}$`) in `core` parsing and again in `cloudFollowUpArgs`; the 120 KiB bound is bytes of the whole argument, `--cloud=` included (`cloud-forms.ts:16-20`), and the follow-up's text is fitted with its lodge line (`cloud-says.ts:22-27`).
   NUL: `Bun.spawn` throws `TypeError` for an argument with a NUL (probe), so a start is refused `agent-off` and a follow-up declined, never truncated; the server's `oneLine` strips control characters from briefs and messages (`ts/src/core/text.ts:47-54`), so only a compromised server can send one.
   Through the terminal: the runner never writes to it (`spawn.ts:269`, input `null`), and a probe printing the trust question and the cursor-position, device-attribute, and colour queries into a `Bun.Terminal` read nothing back within a second, so nothing in the prompt or output can answer a question.
   Forging `View:`: colour codes and OSC links are stripped and still yield the real ID; a carriage return in the middle of a line, a character-set escape, a box border, or a `>` quote before `View:` yield no ID (fails closed); a line split across chunks is joined; a second `View:` line is ignored (untested, M4); an ID echoed from the prompt is I3.
2. Environment: everything in the runner's `process.env` (`ts/src/main.ts:162`) except names starting `LODGE_`, `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, and `CLAUDECODE`; so `HOME`, `PATH`, `SSH_AUTH_SOCK`, `ANTHROPIC_*`, other `CLAUDE_CODE_*`, other `GIT_*` (`GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT`, `GIT_SSH_COMMAND`, `GIT_OBJECT_DIRECTORY`, `GIT_COMMON_DIR`), and the desktop's variables all reach the cloud commands, the same as local sessions get; plus `LODGE_SESSION` (M5).
3. Follow-ups: one at a time per session and in order, yes; a say sent twice only after a 60 s timeout the cloud in fact took (call 9) or after eviction (M6); lost, I1; out of order, no case found; `relayed` without the cloud taking it, only through I1; unbounded growth, I2.
4. Stop: no hang found; the abort path is bounded by the 10 s kill window; a process can outlive the runner, M1; the terminal is closed by its exit callback or, at worst, by the runner's own exit.
5. Placement end: the runner releases its slot after one hour (`cloud-start.ts:9`, `:46`); the server's placement ends only when she or a session above stops it (call 23), so yes, one can stay live for ever; see "For the author".
6. Tests: both negative tests fail under a plausible mutation (exit 0 alone taken as queued fails `a_follow_up_whose_json_is_not_ok_answers_false`; an exit read as `untrusted-folder` fails `an_exit_without_an_id_answers_no_cloud_id_at_once` and two others), so they guard something real; the real-terminal test's reason holds (only a pseudo-terminal shows `isTTY`, only a real process shows it gone) and takes 56 ms in junit; no real waiting anywhere (fake timers throughout, the spawner's 1 s drain on the fake timer); files alone: agent-cloud 290 ms, daemon-cloud-says 143 ms, daemon-cloud 154 ms, e2e runner-cloud 475 ms, serve 159 ms, all as the report says.

## For the author

- A cloud session's placement lives until she stops it (call 23); it is never ended by the runner, by time, or by the cloud.
  Each live one is walked by every reconnect's resend (`relay.ts:148-166`) and by every `declined` frame's `liveCloud()` scan (`relay.ts:128-133`), stays a valid attribution for the project token (call 25), and keeps its thread routed for follow-ups.
  Whether a cloud placement should end after a time without activity, or be listed for her to close, is hers to decide.
- The cloud forms, the trust question's words, and whether the start echoes its prompt (I3) wait on K5.

## Also seen

- `sessionEnv` strips only three git variables (`local-agent.ts:45`); the builder's report says "git variables stripped".
  `GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT` with its keys, and `GIT_SSH_COMMAND` from the runner's environment would reach every session, local or cloud; pre-existing since L.
- A start aborted before its ID is read answers `refused no-cloud-id`, though the CLI may already have created the cloud session; likewise a start past 60 s whose View line was about to come; the cloud then runs a session lodge does not know.
  Inherent in call 23's design; worth one line on the page's refusal text.
- If `watch`'s read loop ever rejected (`agent-cloud.ts:29-33`), the wait timer and abort listener would not be removed and the child not stopped; `Output` catches its own errors today, so this is theoretical.
- `followUp` keeps a whole line once under 64 KiB (`agent-cloud.ts:62`), so `output` can reach 64 KiB plus one line of up to 8 MiB.
- `followUpAnswered` needs the JSON line to end in a newline, since `Child.lines` drops a last line without one (`spawn.ts:17`); that assumption lives in the spawner, not in `cloud-forms.ts`; worth a K5 note.
- The probe's 400 says gave 324 calls, not 400; I did not trace which bound dropped the rest (likely the daemon's frame handling under the in-memory link).
- `bash` in a `Bun.Terminal` with a bare environment reports `TERM=dumb` and an 80 by 24 size; the real CLI's rendering under the runner's (likely unset) `TERM` is a K5 question.
- The cloud start holds a slot of the machine's limit for one hour after `started` (`cloud-start.ts:9`); with the default limit of two, two cloud starts block local starts for an hour (call 17, unchanged here).
- The report's one failing whole-suite run of four, cause unknown, is not explained by anything in this slice that I saw.
