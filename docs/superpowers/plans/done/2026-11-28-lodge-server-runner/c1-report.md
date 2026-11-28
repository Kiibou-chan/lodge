# Step 4, wave 6, slice C1: cloud start and follow-up

Model: Claude Opus 5.5 for every step, one builder, no subagents.
Worktree `server-runner-c1`, branch `server-runner-c1`, base `server-runner` at 5fe94ec.

## Progress

- Read the briefs, the plan's calls 14, 21, 23, 24, sections 5 to 7, slice C1, the wave 5 merge report, and the probes (no cloud probe exists in them).
- Built and tested everything below; each file of mine passes alone, typecheck clean.
- Gate passed; committed 0252e47 and pushed `server-runner-c1`.

## What was built

New, under `ts/`:
- `src/runner/cloud-forms.ts`: the one module of unverified cloud forms (start argument, View line, trust question, follow-up arguments, follow-up answer), headed by a comment saying they are unverified until K5.
- `src/runner/agent-cloud.ts`: `cloudAgent`, the real `CloudAgent`.
  `start` runs the start in a terminal, reads the first `View:` line's ID, never types anything, answers `untrusted-folder` on a trust line seen before any ID, `no-cloud-id` on an exit without an ID or after 60 s (process stopped), and keeps an ID already read when aborted.
  `followUp` runs print mode through a pipe with its input closed, true only for exit 0 and JSON `ok: true`; 60 s then false and stopped; abort stops and waits.
- `src/runner/cloud-says.ts`: follow-ups for `say` frames that carry `cloud`, one at a time per session in position order, `relayed` once the cloud queued it, `declined` otherwise; at most 8 waiting per session, 256 sessions kept; a decline blocks everything past it until the server resends; nothing is answered once the runner stops.
- Tests: `tests/runner/agent-cloud.test.ts` (14), `tests/runner/daemon-cloud-says.test.ts` (9), `tests/e2e/runner-cloud.test.ts` (1).

Changed:
- `src/runner/start.ts`: `CloudCall` (spawner, timers, abort signal, folder, executable, env); `CloudAgent` is `start(call, prompt)` and `followUp(call, cloud, text)`; the cloud prompt carries the `"cloud"` lodge line and the over-limit check goes through `cloudStartArgs`; `followUpRun` gives the follow-up's folder and executable, or null when cloud is off.
- `src/runner/cloud-start.ts`: builds the `CloudCall` with `sessionEnv(env, session, null)` and an abort signal; `stop()` aborts and waits; the 70 s backstop stays above the agent's 60 s.
- `src/runner/daemon.ts`: a say with `cloud` goes to `cloudSays` (the old "no cloud follow-ups here" drop is gone); `stopAll` waits for follow-ups and cloud starts too (open item 6).
- `src/runner/local-agent.ts`: `lodgeLine(…, "cloud")` names `--session r-x` for every lodge session command; `followUpLine(session)`.
- `src/runner/serve.ts`: the one line, `cloud: cloudAgent`.
- `src/runner/index.ts`: exports for the above.
- `tests/fixtures/fake-claude.ts`: answers `-p --cloud <id> --output-format json -- <text>` strictly, `{"ok":true,…}`.
- `tests/runner/daemon-cloud.test.ts`, `serve-world.ts`, `serve.test.ts`, `tests/e2e/served-runner.ts`: the new signature, env and folder checks, a cloud hello test, extra agents for the e2e world.

## Tests, each seen failing first

Each line is the `(fail)` line bun printed before the code existed (stubs or the old wiring).
- agent-cloud: `(fail) a_prompt_starting_with_a_dash_stays_inside_the_cloud_argument`, `(fail) a_follow_up_text_starting_with_a_dash_comes_after_the_end_of_options`, `(fail) a_cloud_id_with_a_newline_a_space_or_a_leading_dash_is_refused_before_spawning`, `(fail) a_cloud_argument_over_120_KiB_of_UTF_8_is_refused_brief_too_long_counted_in_bytes`, `(fail) the_view_line_gives_the_cloud_id_and_nothing_else_does`, `(fail) the_id_is_read_from_coloured_output_split_across_chunks_and_nothing_is_typed`, `(fail) the_trust_question_answers_untrusted_folder_and_stops_the_process`, `(fail) sixty_seconds_without_an_id_answer_no_cloud_id_and_stop_the_process`, `(fail) an_abort_stops_the_process_and_keeps_an_id_already_read`, `(fail) a_follow_up_runs_in_print_mode_with_its_input_closed_and_answers_by_its_json`, `(fail) a_follow_up_with_no_answer_in_sixty_seconds_answers_false_and_stops`, `(fail) a_cloud_start_and_a_follow_up_run_against_the_fake_claude` (real `Bun.Terminal`, with its one comment line on what only a terminal shows).
- Two agent-cloud tests passed on the stubs, since they assert a negative answer: an exit without an ID answers `no-cloud-id`, and a follow-up not `ok` answers false. They stay as guards; neither was seen failing.
- daemon-cloud-says: `(fail) a_cloud_say_goes_as_a_follow_up_from_the_config_folder_and_is_answered_relayed`, `(fail) says_for_one_cloud_session_go_one_at_a_time_in_order`, `(fail) a_failed_follow_up_is_declined_and_nothing_past_it_is_sent_until_it_goes`, `(fail) a_say_at_or_below_the_last_delivered_position_is_answered_relayed_and_not_sent`, `(fail) more_than_eight_waiting_says_are_declined`, `(fail) a_cloud_say_on_a_runner_without_cloud_is_declined`, `(fail) a_text_over_the_argument_limit_goes_as_lodge's_sentence_naming_its_size`, `(fail) a_follow_up_that_throws_is_declined_and_its_error_logged_by_name`, `(fail) stopping_the_runner_aborts_a_follow_up_waits_for_it_and_sends_no_answer`.
- daemon-cloud: `(fail) a_cloud_start_is_answered_with_its_cloud_id_and_holds_no_folder` (new call shape), `(fail) lodge's_cloud_line_names_the_session_for_every_lodge_session_command`, `(fail) a_cloud_start_process_that_exits_is_not_reported_as_exited`, `(fail) stopping_the_runner_stops_a_cloud_start_in_flight_and_waits_for_it`.
- serve: `(fail) a_served_runner_with_cloud_in_its_config_offers_it_in_its_hello`.
- e2e: `(fail) a_cloud_start_is_placed_with_its_cloud_id_and_a_page_reply_goes_to_it_as_a_follow_up` (with the `serve.ts` line stashed: `expect(received).toMatchObject(expected)`).

Alone, each file: agent-cloud 244 ms, daemon-cloud-says 151 ms, daemon-cloud 135 ms, e2e runner-cloud 454 ms, serve 127 ms (wall time including bun start).

## Calls made

Each with its cost if wrong.
1. The unverified forms live in `cloud-forms.ts`, apart from the agent. Cost: none beyond one more module.
2. `CloudAgent` became `start(call, prompt)` and `followUp(call, cloud, text)` with a `CloudCall` carrying timers, an abort signal, and env, needed for the 60 s wait, stopping, and the environment. Cost: C2 or the merge must follow the new shape if it touched the old one.
3. Start and follow-up env is `sessionEnv(env, session, null)`: `LODGE_SESSION` set, the runner's `LODGE_` variables and git variables stripped, no token. Cost if the cloud session needs a token to report: call 23 needs a token route for cloud sessions.
4. Follow-ups run with cwd the runner's config folder, since the say frame carries no project and that folder holds no project's agent settings or `.mcp.json`. Cost if the real CLI needs the repository folder for `-p --cloud`: the say frame gains the project and the follow-up picks a folder.
5. The follow-up's lodge line names the session only, no task, since another runner of hers need not know it. Cost: the cloud session sees no task ID in follow-ups (it has it from the start line).
6. The cloud start line tells the session to pass `--session r-x` to every lodge session command, reading call 23's "report with `lodge session …`". Cost if wrong: one line of wording.
7. A follow-up over 120 KiB is replaced by lodge's sentence naming its size, mirroring the relay's 256 KiB rule. Cost: a long message reaches the cloud as a notice only.
8. Follow-ups queue per session, 8 waiting at most, beyond that declined; a decline blocks everything past it until the server resends; 256 sessions kept, the oldest idle one forgotten. A failing session is retried at each server trigger. Cost if the CLI fails for good on one session: one spawn per trigger for it.
9. A follow-up gives up after 60 s and is declined. Cost if the real CLI takes longer to queue: spurious declines and resends (possible duplicates in the cloud).
10. A say on a runner without cloud is declined with a log line. Cost: the server keeps retrying on that runner; the hub routes says to the last say's machine, so the server must pick a runner with cloud.
11. `stopAll` aborts and waits for cloud starts and follow-ups (open item 6). Cost: a stop waits up to one process stop.
12. An aborted start that already read an ID answers `started`, so the cloud session is not lost. Cost: none known.
13. The trust-question pattern is a guess; undetected, the 60 s wait answers `no-cloud-id` and stops the process. Cost: a 60 s wait and the wrong reason.
14. A start is answered once the terminal output ended (after exit) or at 60 s. Cost if the real start never exits after printing View: every start waits 60 s, though the ID read is still answered `started`.
15. A say is answered `relayed` only after the cloud queued it (exit 0 and `ok: true`).
16. Follow-ups use a pipe, not a terminal. Cost if `-p --cloud` needs a TTY: follow-ups fail and are declined until it changes to `spawner.terminal`.
17. The earlier rulings stay as built: a cloud start is refused `busy` when every folder is busy, and cloud starts count toward the runner's bound (held one hour after `started`).

## Assumed cloud forms (unverified until K5)

All in `ts/src/runner/cloud-forms.ts`, the plan's reading of Claude Code 2.1.312 (research of 2026-11-02):
- Start: one argument `--cloud=<lodge line>\n<brief>`, run in a terminal, at most 120 KiB in bytes.
- The ID: a line `View: https://…/session_<id>` (query or fragment allowed), after colour codes are stripped; the ID must match `CLOUD_ID`.
- The trust question: any line matching `do you trust`, `trust (the files in) this folder`, or `one you trust`, case ignored. Its real words were never recorded.
- Follow-up: `-p --cloud <id> --output-format json -- <text>`, input closed, through a pipe.
- Follow-up answer: exit 0 and stdout one JSON object with `ok: true`.

## Gate

`flock heavy.lock sh scripts/check-ts.sh`: exit 0, 64 s wall in all (biome, tsc, depcruise, knip, bun test).
`bun test`: 3661 pass, 0 fail, 322 files, 38.53 s as bun reports it.
Three slowest files (junit times, run under the lock): `tests/api/challenge-limit.test.ts` 2.3 to 2.5 s, `tests/e2e/hook-reports.test.ts` 2.3 s, then `tests/hook/entrypoint.test.ts` 1.9 s or `tests/runner/serve-stop.test.ts` 1.9 s (they trade places between runs); none is mine.
Mine in the full run: agent-cloud 0.21 s, e2e runner-cloud 0.08 s, daemon-cloud-says 0.03 s, daemon-cloud 0.02 s.
One of four whole `bun test` runs (with `--reporter=junit`) exited 1; its output was deleted before I read it, and the three runs after it, plain and junit, all passed 3661 of 3661. Cause unknown, possibly a flaky test outside this slice.

## Not done

- No real-binary check: every form above is unverified.
- No test that a real `claude --cloud=` start exits after printing its View line.

## For the coordinator's real-binary check

All in a throwaway repository she trusts, never in a lodge checkout, the ID from step 1 reused below.
1. `claude --cloud="-lodge test: reply with one word."` in a terminal. Expect a line `View: https://…/session_…` and the process to exit by itself. No View line: the start form or `VIEW` is wrong. No exit: call 14 costs 60 s per start.
2. The same in a new folder never opened before. Record the trust question's exact words; if `TRUST` does not match them, fix it.
3. `claude -p --cloud <id> --output-format json -- "-a text starting with a dash"` with input closed and no terminal (`</dev/null | cat`). Expect exit 0 and one line of JSON with `"ok":true`. Another shape: fix `followUpAnswered`. A failure that names a terminal: call 16 is wrong. A failure in a folder outside the repository: call 4 is wrong.
4. `claude -p --cloud session_bad --output-format json -- x`. Expect a non-zero exit (the runner refuses a malformed ID before spawning anyway).
5. Run step 3 from an empty folder that is not a repository (the runner uses `~/.local/state/lodge/follow-up`). Works: call 4 holds.
6. Note whether step 1 prints the prompt or a title made from it, and whether either command runs local hooks.

## Also seen

- `start.ts` refuses a codex start that carries a token: `(agent === "claude-code") !== (token !== null)`.
- The plan's C1 file list left out `daemon.ts`, `start.ts`, `cloud-start.ts`, and `local-agent.ts`, all of which C1 had to change.
- `realbin-probes.md` has no cloud probe.
- The relay's message limit (256 KiB) is above the cloud argument limit (120 KiB), hence call 7.
- `src/app/runner-hub.ts` is at 299 lines (untouched).
- `src/app/relay.ts` reads every thread on each pass (T's m5).
- Biome reports `useLiteralKeys` infos in `agent-codex.ts`, `config.ts`, `register.ts`, `stream-json.ts`, and `local-agent.ts` (infos only, existing style).

## Fix round

Model: Claude Opus 5.5. Review `c1-review.md` (4 Important, 6 Minor), all ten fixed. Commit e83b59d, pushed.
Each finding, its fix, and the `(fail)` line its test printed before the fix:
- I1: `missed` is the sorted list of declined positions not yet sent; a say above its least one is declined before and after sending, and `taken` drops below it. `(fail) a_say_declined_behind_an_earlier_decline_is_kept_and_nothing_past_it_is_relayed` (the reviewer's sequence 1, 1, 2 to 8, 10; 9 now goes, relayed 1 to 10 in order).
- I2: `FOLLOW_UPS = 2` beside `PENDING_MORE` in `daemon.ts`, passed to `cloudSays`; a say that would start a session's queue while two are running is declined (and kept as missed); when all 256 kept entries are busy or hold a decline, the say is declined without an entry, so the map never passes 256. `(fail) says_for_four_hundred_sessions_run_no_more_follow_ups_than_the_runner's_bound`.
- I3: `VIEW` pinned to `https://claude.ai/code/session_<1 to 64>` with only a query or fragment after; `startIdOf(line, prompt)` in `cloud-forms.ts` ignores an ID the prompt holds; the first valid ID is kept and a second different one fails closed (`no-cloud-id`). Picked fail-closed over first-wins: two different IDs mean the output is not what K5 will have seen. `(fail) the_view_line_gives_the_cloud_id_and_nothing_else_does`, `(fail) the_id_is_the_path's_last_segment_and_never_comes_from_a_query_or_fragment`, `(fail) an_id_that_also_occurs_in_the_prompt_is_ignored`, `(fail) the_same_id_twice_starts_and_two_different_ids_fail_closed`.
- I4: in `cloud-says.ts`, a follow-up that answers false or throws is tried once more after `RETRY_AFTER = 10_000` on the injected timers, then declined; a stop during the back-off ends it with no retry and no answer. `(fail) a_failed_follow_up_is_tried_once_more_after_its_back_off_and_relayed_when_it_goes`, `(fail) stopping_the_runner_during_a_back_off_ends_it_without_a_retry_or_an_answer`; the two existing failure tests now advance past the back-off (`(fail) a_follow_up_failed_twice_is_declined_and_nothing_past_it_is_sent_until_it_goes`, `(fail) a_follow_up_that_throws_is_declined_and_its_error_logged_by_name`). `relay.ts` untouched for this.
- M1: `watch` awaits `child.stop()` on `late` and `stop` as on `aborted`; the cloud-start backstop is 75 s (`daemon-bounds` test moved from 70 to 75 s); `daemon.ts` comment now names these cases. `(fail) a_start_or_follow_up_stopped_on_its_wait_answers_only_once_its_process_is_gone` (a `MemoryChild` whose stop is held: the answer waits for it, for a start timeout, a follow-up timeout, and the trust question).
- M2: follow-ups run in `$XDG_STATE_HOME/lodge/follow-up`, else `~/.local/state/lodge/follow-up`; `emptyFolder` in `config-file.ts` (the runner's one file module, per the file-confinement rule) makes it 0700 and refuses a non-folder or a folder with anything in it, before spawning. `(fail) a_follow_up_runs_in_a_folder_of_its_own_made_private_and_empty`, `(fail) a_cloud_say_goes_as_a_follow_up_from_an_empty_folder_of_the_runner_and_is_answered_relayed`.
- M3: `leftOutMessage(bytes, receiver, limit)` in `core/runner-frames.ts`, used by `relay.ts` and `cloud-says.ts`. `relay.ts` change: one import name and the one `text:` expression, wording unchanged (relay tests pass as they were). `(fail)` of the new core test: the import was missing (`0 pass, 1 fail`).
- M4: the View-line tests above, and `a_trust_line_after_the_id_is_ignored`, which passed on the code as built (it guards the reviewer's mutation, not a bug).
- M5: `agentEnv(base)` in `local-agent.ts` (the runner's environment less its own variables); cloud starts and follow-ups use it, so no `LODGE_SESSION`; `sessionEnv` builds on it. `(fail) a_cloud_start_is_answered_with_its_cloud_id_and_holds_no_folder` (env expectation).
- M6: `of` deletes and sets on each use; eviction takes the least recently used idle entry with no decline. `(fail) the_session_forgotten_at_the_cap_is_the_one_used_least_recently`.

Calls made in this round, each with its cost if wrong:
- The bound is 2 follow-up processes, a constant, not the config's `limit`. Cost: a burst over several cloud sessions is declined and resent at the next trigger.
- A decline for the bound is kept as missed like any other. Cost: none; the server resends in order.
- When all 256 entries are busy or hold a decline, a say is declined without being kept; a later say of that session in the same burst could then pass it. Needs 256 sessions with outstanding declines at once.
- The retry covers any failed follow-up (false or a throw), not only a timeout. Cost: a session that fails for good costs two processes per trigger instead of one.
- Two different valid IDs fail closed (`no-cloud-id`), with no log line (the agent has no log). Cost: a start that really printed two IDs is refused and its cloud session runs unmanaged.
- The follow-up folder lives under the XDG state folder, not the cache; the folder is checked empty on every follow-up. Cost: anything written into it (by a follow-up itself) makes every later follow-up fail until it is emptied.

Tests: agent-cloud 15, agent-cloud-guards 5, daemon-cloud-says 9, daemon-cloud-says-bounds 5, daemon-cloud 6, daemon-bounds 8, runner-sentences +1; files split to stay under 300 lines (`cloud-agent-world.ts`, `cloud-says-world.ts`).

Gate (`flock heavy.lock sh scripts/check-ts.sh`), after the fix round: the first run failed on knip (an unused helper export), the second on the old 70 s backstop test, the third and fourth each on `a_say_during_shutdown_is_neither_written_nor_relayed_and_leaves_no_child` (serve-stop, a local session); the fifth exited 0 in 49 s: 3673 pass, 0 fail, 324 files, `bun test` 38.52 s.

The shutdown test is flaky in the whole suite only: on base 5fe94ec 0 failures in 4 whole runs, on 0252e47 1 in 3, on this round 2 in 3 (plus the first round's unexplained 1 in 4); alone and with `tests/runner` (448 tests, twice) and with the cloud process tests (6 times) it never failed. Its cause as read: the spawner's `end` resolves right after sending SIGKILL (`spawn.ts`, `emptied()` after `send("SIGKILL")`), and the test checks `/proc` for the grandchild at once, so a grandchild not yet dead reads alive. Why C1 makes it more frequent is not found; not fixed here, since the test and the spawner are outside this slice.

For the author: a cloud placement stays live for ever unless she stops it (call 23); the runner releases its slot after an hour, but the server's placement, its resends, and its follow-up routing go on.

Added to the real-binary check: step 1 also records whether the start echoes the prompt or a title made from it (I3); step 5 runs the follow-up from an empty folder, not `~/.config/lodge`; and whether `claude --cloud=` or `claude -p --cloud` runs her local hooks.
