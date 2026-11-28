Counts: Critical 0, Important 1 (outside C2's diff), Minor 9

# Slice C2 · Cloud identity and reports: final review

Model: Opus 5.5 (`claude-opus-5-5`), every step.
Branch `server-runner-c2` at 88d4b5f against `server-runner` at 5fe94ec, read-only.
Probes ran in a scratch extract (`git archive 88d4b5f ts`) under `/tmp/c2probe/`, removed at the end; each run under `timeout` and `systemd-run --user --scope -p MemoryMax=2G`, one test file at a time, no gate rerun.

## Verdict

Merge.
No finding in C2's own code is Critical or Important; the narrowing, the reply path, and the hook fail closed in every case I could construct.
The Minor findings 1 to 3 are each a few lines and worth taking before the merge; the Important one is a flaky test in the base that C2 did not touch.

## Answers to the seven questions

1. With the project token a caller writes any text, cleaned by `suppliedLines` and bounded at 256 KiB, as any live cloud session of the token's own project, into that session's own thread only (`ts/src/app/dispatch.ts:215-230`).
   Refused, each probed: another project (the token's project is the URL's, `ofCloud` is per project), a local placement (its `cloud` is null), an ended or stopped cloud placement (`ofCloud` is live only), a malformed ID (400 before any lookup, `ts/src/api/sessions.ts:82-87`), a guessed ID (404), a person and a session token (403), an extra `thread` field (400).
   The task binding is vacuous: the call names no task, and nothing ties the caller to the session it names (Minor 4).
   Two placements with one cloud ID are accepted at `started`, and the reply goes to the older (Minor 2).
   The reply is never relayed: its writer is the session, and `ownersMessages` takes only writer-less messages by the owner (`ts/src/app/relay.ts:59`).
   `relay.answered` after it gives no loop (the reply is not relayed, and the cloud session's next Stop finds nothing new past `chain.sent`) and no amplification: a forged blank reply can only resend a follow-up the runner declined, once per call ("Also seen").
2. No way found.
   The check keys on the placement by the exact session ID (`ts/src/api/sessions.ts:160-168`); `R-…`, leading or trailing spaces, a trailing newline, and a full-width `ｒ` each give 404 from the run lookup, never a report (probed).
   A hand-recorded run gets a fresh ID from `mintUnused` and is never placed later (`place` refuses a placed session, `startRun` always records a new run), so naming a placed session "the hand-recorded way" is not possible.
3. No way found for a local session to send its last message.
   A launched session has `LODGE_SESSION` and takes the old path, which never sends `last_assistant_message` (`ts/tests/hook/report-cloud.test.ts:45-50`, even with the marker).
   An interactive session has a UUID `session_id`, which `CLOUD_ID` refuses before anything is read (`ts/src/hook/report.ts:52-53`).
   The remaining case is a session whose ID is of cloud form without the marker (a teleported cloud session, or the runner's own `claude -p --cloud` if it fires local hooks, K5): usage only, which is the stated design.
4. `session-usage` with `session: null` resolves through `ofCloud`, then passes the same narrowing: a project token reports usage for any live cloud session of its project (by cloud ID or r- ID) and any hand-recorded run; a session token only for its own run (`ProjectRuns.report` refuses the mismatch, `ts/src/app/runs.ts:74-78`); a person for any.
   Omitting `session` altogether is read as null, so the field became optional for usage (probed); harmless, worth one line in the operation's documentation.
5. `cloud-setup` prints the host and four fixed sentences, no token (tested); the page holds them as static HTML, no script; British English, no em-dashes.
   The text has gaps and one inaccurate sentence (Minor 5, 6).
6. True at 5fe94ec and after: `reply` writes the runner's text unchanged but for the 256 KiB bound (`ts/src/app/dispatch.ts:207-213`).
   On the way to the thread `writeMessage` applies `cleanText` (CRLF to LF and strip, `ts/src/core/threads.ts:165-167`), escapes a line `## Message N` (`ts/src/core/threads.ts:25`, `:149`), and refuses a thread that does not read back unchanged (`:153-162`); nothing removes control, format, or bidi characters.
   Probed: a local reply of `x\u001b[31mred‮​hidden\tTab` is stored byte for byte; a forged `## Message 9` header in a reply is escaped and reads back as text.
   Every reader I found cleans on the way out: `lodge thread show` (`ts/src/cli/thread-output.ts:17`), `session messages` (`ts/src/cli/sessions.ts:77`), the relay (`ts/src/app/relay.ts:61`), and the brief (`ts/src/app/brief-text.ts:40`); the page renders no thread text.
   So a confused or compromised local agent can put ANSI sequences, bidi overrides, and zero-width text into the stored thread, and a forged "lodge line" inside its reply, which every reader shows under the session's own label; the residue is the stored file and any export of it read with a raw `cat` (Minor 3, "Also seen").
7. It races, and the race is shown: right after `process.kill(-pgid, "SIGKILL")` the grandchild is still in state R in 100 of 100 trials, and gone 20 ms later (Important 1).

## Findings

### Important

1. `ts/tests/runner/serve-stop.test.ts:159` (base code, not C2's): `alive(grandchild)` is read as soon as serve returns, but serve's contract is that each group "is empty or has had SIGKILL" (`ts/src/runner/following.ts:17-21`), not that its members are gone.
   Case: under the full gate's load the grandchild, which ignores SIGTERM, has been sent SIGKILL but has not yet been scheduled to exit; `/proc/<pid>/stat` shows R, `alive` answers true, the test fails.
   Proof: a probe that spawns `sh -c "trap '' TERM; sleep 30 & …"` detached, sends SIGKILL to the group, and reads the sleep's state at once saw R in 100 of 100 trials and nothing 20 ms later.
   Fix: assert the contract, not the kernel's timing: the spy already shows SIGKILL to `-pid` (`untilKilled`), so drop `alive(grandchild)` from line 159 and keep `alive(pid)` (the main process is reaped before `exited`, so that half is certain).
   If the test must show the grandchild gone, poll it with a cap, `for (let i = 0; i < 200 && alive(grandchild); i++) await Bun.sleep(5)`, which waits only as long as the kernel needs; no form without some real wait exists for a process that is not the test's child.
   Not a reason to hold C2; a fix on the base.

### Minor

1. `ts/src/app/dispatch.ts:219` with `:207-213`: three writers put supplied text into a session's thread and they disagree: the page reply cleans on write (`ts/src/api/page-reply.ts:28`), the cloud reply cleans on write, the local runner reply does not.
   Case: the same agent text lands with ESC and U+202E kept when it comes from a local session and without them from a cloud one.
   Fix: one function in `dispatch.ts`, say `writeReply(project, placement, text)`, that cleans, drops blank, bounds with `replyBody`, and writes as the session; `reply` and `cloudReply` both call it.
2. `ts/src/store/placements.ts:81-83` and `:106-111` (G's code, C2's lookup): `started` accepts a cloud ID that a live placement of the project already holds, and `ofCloud` then answers the older one.
   Case (probed with `runnerWorld`, whose fake runner answers every cloud start with `session_01abc`): two live cloud sessions on two tasks; a `session-reply` and a `session-usage` meant for the newer land on the older, and the newer's thread never gets its replies.
   In production only a runner reporting a wrong or hostile ID makes this, but call 25 names the case and nothing refuses it.
   Fix: in `started`, refuse with `Conflict` a cloud ID held by a live placement of the same project (or of any project), with a test.
3. `ts/src/app/dispatch.ts:219`: `suppliedLines` maps each line through `oneLine`, which turns a tab into a space (`ts/src/core/text.ts:53`).
   Case (probed): a cloud reply holding `func f() {\n\treturn\n}` is stored as `func f() {\n return\n}`; a Makefile or Go snippet in a cloud reply is changed, while the same reply from a local session keeps its tabs.
   Fix: with Minor 1, decide once whether a reply's tabs survive; if they should, clean with a variant that keeps `\t` (the HIDDEN class already excludes it once the tab replacement is skipped).
4. `ts/src/api/sessions.ts:160-168`, `ts/tests/api/cloud-identity.test.ts`: the plan's first test, "a project token naming a live cloud session on another task is refused", is not written, and the plan's "whose task is the call's task" (call 25, slice C2 "Files") is not built; the builder's call 2 says why, but the plan's test vanished without a line saying so in the test file.
   Case: any holder of the project token, any cloud session of the environment among them, writes as any live cloud session of the project; the cloud ID is not secret, since `session-list` with the project token returns it in each run's `usage` once the session's first Stop has reported (probed).
   This is the attribution the plan's threat sketch accepts ("it can claim another cloud session's ID"), and a role reply `by: r-xxxxxx` through `reply` already reads the same in the thread (probed: only the stored `writers` entry differs).
   Fix: none in code; the author confirms call 25 as built, and the plan's line is corrected to "no call carries a task; the session ID fixes it".
5. `ts/src/core/cloud-setup.ts:7` and `ts/src/api/page.html:58`: "lodge tells them apart by the session ID it gives in each prompt" is true for `lodge session …` calls and false for the hook's reports, which lodge tells apart by Claude Code's own cloud session ID.
   Also, items 3 and 4 are statements, not steps, yet are printed and listed as numbered steps.
   Fix: "lodge tells the sessions apart by their Claude Code session ID, which it read when it started each one." and move the last sentence out of the list (a `<p>` after the `<ol>`, a separate line on standard error or after a blank line in the verb).
6. `ts/src/core/cloud-setup.ts:4-9`: the steps name the allowed domain and the secret, as s-xe5bmq asks, but not what else a cloud session needs before any report arrives: `lodge` on the cloud machine's `PATH` (the hook runs `lodge hook stop`), the hook settings and a `.lodge.toml` naming the server committed in the repository (`hookPlace`, `ts/src/cli/hook-send.ts:41-48`), and in what form the secret must reach the request (the hook sends no token of its own in the cloud tests, so the environment must add `Authorization: Bearer …`; unverified, K5).
   Case: she follows the four lines, and nothing reaches lodge, with no message saying why.
   Fix: for the author whether the verb carries those lines now or after K5; at least one line pointing at the hook setup.
7. `ts/src/runner/command.ts:91-94`: the allowed-domain step prints `host`, which carries a port when the server URL has one (`lodge.example.org:8443`), while an allowed-domains list takes a name; and the "this machine" test is a second copy of the loopback list in `ts/src/core/server-url.ts:15` (and `:18`), so the two can drift.
   Case: a server on `https://lodge.example.org:8443` gets the step "add lodge.example.org:8443 to the allowed domains".
   Fix: print `hostname` in the domain step (with the port in a sentence of its own when it is not the scheme's default), and export one `isLoopbackHost(hostname)` from `server-url.ts` for both uses.
8. `ts/src/hook/report.ts:54-56`: the hook sends `last_assistant_message` unbounded.
   Case: a reply over the server's 8 MiB request limit is refused whole, so the thread gets neither the reply nor lodge's "left out" sentence, and the reply's upload can use up the 2-second deadline that the usage send shares (`ts/src/cli/hook-send.ts:81-103`), losing the usage too.
   Fix: bound on the hook with the same sentence the server writes (export `replyBody` or its sentence from one place) before sending.
9. `ts/tests/api/cloud-identity.test.ts`, `ts/tests/hook/report-cloud.test.ts`: the slice's "Done" ("with the fake hook payload, a cloud session's reply lands in its thread") is shown only in two halves, hook to fake send and API to thread; no test drives a Stop payload through `report`, `hookSender`, and the API into the thread, as `tests/e2e/hook-reports.test.ts` does for a local session.
   Fix: one case in that e2e file with `CLAUDE_CODE_REMOTE=true`, no `LODGE_SESSION`, and a launched cloud placement.

## The builder's calls

1. Sound: a project token can record a run by hand on any task anyway, so refusing it reports on such runs would protect nothing.
2. Sound for `session-reply` (the thread is the placement's, an extra `thread` is refused); for the report operations it is a silent departure from the plan's text and test (Minor 4), which the author confirms.
3. Sound, fails closed, one constant; K5 decides it.
4. Sound; K6 decides whether the hook's ID has cloud form.
5. Sound; the only abuse is a forged blank reply resending a declined follow-up, bounded at one say per call ("Also seen").
6. Sound.
7. Sound, stricter than the narrowing.
8. Sound; the page test pins the wording to one source.
9. Acceptable for the trust step; but the steps miss what the hook itself needs (Minor 6).
10. Sound; the front-door list is the place for TypeScript-only core files.

## For the author

- Call 25 as built: any holder of the project token may write a reply as any live cloud session of the project, by a cloud ID that `session-list` shows; the plan accepts this as attribution (Minor 4).
- Whether `cloud-setup` should also say how the hook reaches lodge from the cloud, now or after K5 (Minor 6).

## Also seen

- A forged blank `session-reply` makes the server treat the session's turn as over and resend a follow-up the runner declined (`ts/src/api/runners.ts:119-124`); the attacker gains no text of their own in the session, and each call buys at most one `say`, which the runner declines again if busy; after C1 this could send the owner's waiting follow-up while the cloud turn is still running.
- At 5fe94ec the runner drops every cloud `say` (`ts/src/runner/daemon.ts:139`), so the cloud follow-up path of call 5 does nothing until C1 lands; C2's test drives `declined` by hand.
- Three copies of `REPLY_LIMIT = 256 * 1024` (`ts/src/runner/frames.ts:3`, `ts/src/app/dispatch.ts:28`, `ts/src/api/page-reply.ts:8`) and two different "left out" sentences for one job (`ts/src/runner/frames.ts:11`, `ts/src/app/dispatch.ts:43`).
- Every cloud session of an environment whose repository carries the hook, a session she started by hand included, sends its last message and the project token to lodge, which answers 404; the text goes only to her own server, but she may not expect it.
- A role reply `by: r-xxxxxx` through the plain `reply` operation reads in a thread exactly like the session's own message (probed); reserving the session-ID form for sessions would make the writer visible without reading `writers`.
- Error texts echo the supplied value raw: `no session named r-444444\n` keeps the newline (probed); whether the CLI cleans error messages before printing I did not check.
- The stored thread files keep ANSI and bidi characters from local agent replies and from any agent's `reply`; if threads are exported into the repository, `git diff` or `cat` in her terminal shows them raw.
- `ofCloud` filters no `kind`; it relies on the hub refusing a cloud ID on a local `started` (`ts/src/api/runner-hub.ts:129-131`), which holds today.
- C2's test files are fast (largest 0.72 s alone, per the builder); no real waiting, spawn, or compile in them.
