# Slice C2 · Cloud identity and reports: report

Model: Opus 5.5 (`claude-opus-5-5`), every step.
Worktree `server-runner-c2`, branch `server-runner-c2`, base `server-runner` at 5fe94ec.

## Status

Done; gate exit 0.
Commits: 606b553 (identity, reports, reply), then 88d4b5f (cloud-setup and the page text).

## Modules the plan names by role

- "The module where B checks a project token naming a session": the report path is `ts/src/api/sessions.ts` (`sessionOperation`, which already held O's "a project token stops no session" check) over `ProjectRuns.report` in `ts/src/app/runs.ts` (which scopes a session token to its own session and let any project token report on any session).
- "The module of step 2's report payload types": `ts/src/app/run-model.ts` (`SessionReport`).
- F's `send`: `hookSender` in `ts/src/cli/hook-send.ts` (its `OPERATIONS` table); `main.ts` only wires it.

## What was built

- `isCloudSession(env)` and `CLOUD_MARKER = "CLAUDE_CODE_REMOTE"` in `ts/src/hook/report.ts`; the marker must equal `"true"`; anything else, or no marker, is not cloud.
- A Stop with no `LODGE_SESSION` and a `session_id` of cloud form (`CLOUD_ID`) sends, when marked and with a non-empty last message, `{kind:"reply", claudeSession, text}`, then always `{kind:"usage", session:null, claudeSession, usage}`.
  Without the marker: usage only.
  Local sessions are unchanged and never send their last message.
- `session-reply` (wire `reply`) in `ts/src/api/sessions.ts`: project token only; `claudeSession` must match `CLOUD_ID`; looked up with `placements.ofCloud` (live only); text through `suppliedLines` and the 256 KiB reply bound shared with `reply` (`replyBody` in `ts/src/app/dispatch.ts`); written as the session (`agent(null, {id: session, task})`, `by` = the session) on the placement's own thread; blank after cleaning writes nothing.
- Report narrowing: `mayReportOn(actor, placement)` in `ts/src/app/session-rules.ts`; a project token reports on a session lodge placed only while that placement is a live cloud one; `session-usage` with `session: null` maps `claudeSession` through `ofCloud`.
- `lodge runner cloud-setup`: prints the steps from `cloudSetupSteps(host)` (`ts/src/core/cloud-setup.ts`) with the host of the configured server, and a warning on standard error when that host is this machine; prints no token.
- The page's Machines section carries the same steps as static HTML text, for "this server's public name".

## Tests, each seen failing first

- `tests/hook/report-cloud.test.ts` (8): first run failed with "Export named 'CLOUD_MARKER' not found".
- `tests/api/cloud-identity.test.ts` (7): first run failed on the narrowing, the session-less usage, and the then unknown `session-reply` operation.
  The declined-follow-up test was made to depend on `relay.answered` with a blank reply; a mutation run without the `answered` call failed it.
- `tests/cli/hook-send.test.ts` (+1): failed on `toEqual` (no `reply` operation in the wire table).
- `tests/runner/command.test.ts` (+4, help line extended) and `tests/api/page.test.ts` (+1): first run failed with "Export named 'cloudSetupSteps' not found".

## Calls made

1. Narrowing covers only sessions lodge placed: a local placement is refused, a stopped cloud placement is refused, and a session recorded by hand (no placement) stays reportable by a project token, as in step 2 and O's test.
   Cost if wrong: a project token can still speak for a session recorded by hand; the fix is one line in `mayReportOn`.
2. "Checked against the task it starts for": report calls carry no task field, so the binding holds by construction; `session-reply` writes only into the placement's own thread, and an extra `thread` field is refused (400).
   Cost if wrong: none found; a later field naming a task would need the check added.
3. The marker is `CLAUDE_CODE_REMOTE` equal to exactly `"true"`, in one constant marked unverified (K5).
   Cost if wrong: cloud replies never reach the thread (fails closed: usage still lands); one constant to change.
4. Session-less hook reports are sent only when `session_id` matches `CLOUD_ID`, so the author's interactive sessions (UUID IDs) send nothing.
   Cost if wrong: if cloud session IDs inside the hook are not of `session_...` form (K6), nothing is sent from the cloud; the server could not map such an ID anyway.
5. A cloud reply triggers `relay.answered`, so a follow-up the runner declined is sent again after the reply, even a blank one; a non-blank reply also triggers through the publish, as every message does.
   Cost if wrong: one extra say per cloud turn while a follow-up waits; the runner declines it again if the session is busy.
6. `session-reply` is allowed only with a project token; a person and a session token are refused (403).
   Cost if wrong: none for current callers; a session token caller would need its own branch.
7. `session-end` stays out of the narrowed reports: it keeps O's wider rule "a project token stops no session".
   Cost if wrong: none, it is stricter.
8. `cloud-setup` steps live in core so the runner and the page test share one wording; the page holds them as static text, since the page script fetches no runner config.
   Cost if wrong: the page and the verb can drift only if someone edits the HTML without running the page test.
9. The "run claude once in the folder to trust it" step was left out of `cloud-setup`: it is about local folders, and `add-project` already speaks of running the folder's settings unattended.
   Cost if wrong: one line to add to `cloudSetupSteps`.
10. `cloud-setup.ts` is added to the core front-door test's list of TypeScript-only files, beside `runner-*.ts` and `server-url.ts`, since Python's core has no counterpart.
    Cost if wrong: if that list is meant to stay closed, the function moves to `ts/src/runner/` and the page test imports it from there.

## For the coordinator's real-binary check

- K5: in a Claude Code cloud session, the hook's environment carries `CLAUDE_CODE_REMOTE=true` (exact name and value); and it does not carry it in a local session.
  If the name or value differs, change `CLOUD_MARKER` or the comparison in `ts/src/hook/report.ts`.
- K6: the `session_id` in a cloud session's Stop hook payload equals the cloud session ID lodge reads at start (`session_` and letters and digits, `CLOUD_ID`), and the Stop payload carries `last_assistant_message`.
  If the hook's ID differs from the one lodge placed, `ofCloud` finds nothing and both reply and usage are refused with 404.
- Also check: the environment's network secret reaches the hook as `LODGE_TOKEN` and the allowed domain lets the hook reach the server.

## Also seen

- The local `reply` path (a runner's reply for a local session) does not pass `suppliedLines`; only cloud replies are cleaned.
- A cloud session cannot use `session ask` or `session messages`, since `sessionOf` requires a session token.
- The hook does not bound `last_assistant_message` before sending; the server's request limit is 8 MiB, and the 256 KiB reply bound applies after.
- Biome reports 241 infos, all present on the base.
- `ts/src/api/runner-hub.ts` was not touched (299 lines).
- `tests/runner/serve-stop.test.ts` `a_say_during_shutdown_...` failed once under the full run (grandchild alive at line 159), and one junit timing run exited 1 with its log not kept, likely the same; it looks like a timing race in the process-group kill, outside C2.
- `cloud-setup` reads the config, so on a machine with no runner config it says to register first; the page carries the same steps for people without a runner.

## Gate

`flock heavy.lock sh scripts/check-ts.sh`, run twice.
First run: exit 1, two failures: `front_door_exports_nothing_else` (core front door, `cloudSetupSteps` not listed; fixed, call 10) and `a_say_during_shutdown_is_neither_written_nor_relayed_and_leaves_no_child` in `tests/runner/serve-stop.test.ts` (grandchild still alive at line 159; passed three times alone and in every later full run; not in C2's code).
Second run: exit 0, 3655 pass, 0 fail, 321 files; wall time of the whole check 48 s, of `bun test` 37.6 s.
Three slowest test files (junit run under the lock): `tests/api/challenge-limit.test.ts` 2.32 s, `tests/e2e/hook-reports.test.ts` 2.25 s, `tests/hook/entrypoint.test.ts` 1.89 s; none is C2's.
C2's files alone: `cloud-identity` 0.72 s, `page` 0.38 s, `hook-send` 0.24 s, `command` 0.11 s, `report-cloud` 0.09 s.

## Fix round

Review: `c2-review.md` (verdict merge, 9 Minor). Commit 06a5527 on `server-runner-c2`, pushed. Model: Opus 5.5.

- Minor 1: one `writeReply` in `ts/src/app/dispatch.ts` cleans, drops blank, bounds, and writes as the session, for the local runner `reply` and for `cloudReply`.
  Test `a_local_and_a_cloud_reply_store_the_same_cleaned_text_with_its_tabs` (`ts/tests/api/cloud-reply.test.ts`); failing first: `expect(received).toEqual(expected)`, the local reply kept U+202E and U+200B.
- Minor 3: `suppliedLines` (`ts/src/core/text.ts`) keeps tabs and still drops every other hidden character; no second cleaner. This also changes the page reply, the relay, the brief, and the CLI's thread and task output, which all use it: tabs now survive there too.
  Test `supplied_lines_keep_tabs_and_drop_the_other_hidden_characters`; failing first: `expect(received).toEqual(expected)` (tab turned to a space).
- Minor 2: `started` refuses with `Conflict` a cloud ID held by another live placement of the same project, on the memory fake and on SQLite; the same session reporting it again, another project, and an ended holder are allowed.
  Contract test `started_refuses_a_cloud_id_a_live_placement_of_the_project_holds`, run on both; failing first: "Expected promise that rejects, Received promise that resolved".
- Minor 8: `replyBody` moved to `ts/src/core/text.ts`, one bound and one sentence for the server and the hook; the hook bounds `last_assistant_message` before sending.
  Test `a_cloud_stop_sends_lodges_sentence_in_place_of_a_last_message_over_256_kib`; failing first: `expect(received).toEqual(expected)` (the whole text was sent).
- Minor 5, 6, 7: `cloudSetup(hostname, port)` (`ts/src/core/cloud-setup.ts`) gives four steps (lodge on the cloud machine's PATH; commit `lodge hook settings` output and a `.lodge.toml`; the host name, without its port, in the allowed domains, with the port in its own clause; the project token as network secret, its form marked "not yet checked") and two notes (lodge tells cloud sessions apart by their Claude Code session ID read at start; lodge sets none of this). The verb numbers the steps and prints the notes after a blank line; the page has the steps in an `<ol>` and the notes as `<p>`. One loopback list, `isLoopbackHost` in `ts/src/core/server-url.ts`, used by `serverUrl` (its http pattern is built from the list) and by the verb.
  Tests in `ts/tests/runner/command.test.ts`, `ts/tests/api/page.test.ts`, `ts/tests/core/server-url.test.ts`; failing first: "Export named 'cloudSetup' not found" and "Export named 'isLoopbackHost' not found".
- Minor 9: `a_cloud_stop_payload_through_the_hook_lands_in_the_thread_as_the_session` drives a Stop payload through `report` and `hookSender` (the fetch adds the project token, as the environment would) into the API, the thread, and the run's usage. It passed on its first run, since the halves were already built; it pins the joined path. It lives in `ts/tests/api/cloud-reply.test.ts`, not `tests/e2e/`, because the e2e project has no runner to place a cloud session.
- Minor 4: not built, as directed; see "Open, for the author".
- Important 1 (`serve-stop.test.ts`): left alone, as directed.

`cloudWorld` moved out of `cloud-identity.test.ts` into `ts/tests/api/cloud-world.ts` so both API test files share it.

Gate after the fix round: exit 0, 3663 pass, 0 fail, 322 files; wall time of the whole check 46 s, of `bun test` 36.9 s.

## Open, for the author

- Call 25 as built (review Minor 4): any holder of the project token can reply as any live cloud session of the project, and the cloud ID is readable through `session-list`.
  The plan's test "a project token naming a live cloud session on another task is refused" is not written, since no call carries a task; the plan's line would read "no call carries a task; the session ID fixes it".
- Whether `cloud-setup`'s secret step keeps its "not yet checked" clause after K5, or changes to what the real check shows.

## Also seen in the fix round

- `REPLY_LIMIT` still has copies in `ts/src/runner/frames.ts` (with its own "was not sent" sentence) and `ts/src/api/page-reply.ts`; out of this round's scope.
- `replyBody` counts bytes with `TextEncoder`, which counts a lone surrogate as three bytes where `encodeUtf8` threw; the write path refuses such text later as before.
