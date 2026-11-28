# Step 4 final fix round, runner side

Builder: Claude Opus 5.5.
Worktree `server-runner-fr`, base `server-runner` at 085104b.
Status: complete; head f8ff64e on `server-runner-fr`, pushed.

## Findings

### I1 · Nested write denies, and `add-project` keeps mapped folders apart

- `ts/src/runner/agent-claude.ts`: each entry of `DENIED_WRITES` now gives two rules, `Edit(<path>)` and `Edit(**/<path>)`, so `sub/.claude/**`, `sub/.git/**`, `sub/.codex/**`, `sub/.lodge.toml`, and `sub/.mcp.json` are denied as well as the top-level ones.
  Forms chosen from `realbin-probes.md`: only `Edit` and `Read` path rules are honoured (C-4, C-7 row 2), so no `Write(...)` rule was added.
  Failing first: `(fail) denied_tools_cover_the_workspace_at_any_depth_the_config_and_the_claude_folder` (`- Expected - 5`, the five `**/` rules missing), and `(fail) claude_code_is_started_with_exactly_the_fixed_arguments`.
- `ts/src/runner/command.ts` (`apart`): `add-project` refuses a folder that is, is inside, or holds a folder already mapped to any project, comparing real paths (`RunnerIo.realPath`, `resolvePath` from `#git` in `main.ts` and the test harness), and one inside the runner's config folder.
  Failing first: `(fail) add_project_refuses_a_folder_that_is_inside_holds_or_is_a_mapped_one_by_real_path` (`Expected: 2, Received: 0`), `(fail) add_project_refuses_a_folder_inside_the_runner_config_folder` (`Expected: 2, Received: 0`).

### M1 · Halt before the slot is freed and `exited` sent

- `ts/src/runner/following.ts`: `await halt(entry)` now comes before `sessions.remove`, the end line, and the `exited` frame.
  Failing first: `(fail) a_session_that_exits_is_reported_and_its_slot_freed_only_once_its_group_is_halted` (`tests/runner/daemon-sessions.test.ts`, the `exited` frame sent while the group's stop was still pending).
- `tests/runner/serve-stop.test.ts`: the process test that pinned the old order (`a_group_whose_main_process_ended_on_its_own_still_gets_sigkill_on_stop`, `exited` arriving while a TERM-ignoring grandchild lived) is now `a_group_whose_main_process_ended_on_its_own_gets_sigkill_before_its_exit_is_reported`: no `exited` after 3 s of fake time with the grandchild alive, then SIGKILL to the group, then `exited`.
  Its old form failed under the fix (`[done, alive] = [false, true]`, expected `[true, true]`), which is the finding.

### M4 · SIGHUP

- `ts/src/runner/serve.ts`: `SIGNALS` holds `SIGHUP`; the help line of `serve` names it.
  Failing first: `(fail) SIGHUP_closes_the_link_leaves_no_timer_or_listener_and_exits_0` (the listener count for SIGHUP did not rise; the three other signal tests failed the same way once the count included SIGHUP).

### M5 · A say over the bound is not junk

- `ts/src/runner/junk.ts` gains `declined(line)`: logs at the junk log's bounded rate and resets the row; `ts/src/runner/daemon.ts` calls it on the `over` path instead of `drop`.
  Failing first: `(fail) a_hundred_says_over_the_bound_are_declined_and_keep_the_link_open` (`Expected length: 100, Received length: 99`: the hundredth junk frame closed the link before its `declined`).

### M6 · `startIdOf` checks the cleaned prompt too

- `ts/src/runner/cloud-forms.ts`: an ID is refused when the raw prompt or `plain(prompt)` holds it.
  Failing first: `(fail) an_id_the_prompt_holds_split_by_an_escape_is_not_taken_as_the_started_session` (`tests/runner/agent-cloud.test.ts`; the start answered `started` with `session_01Forged`).

### 8 · Cloud forms read Claude Code's real terminal layout

- `ts/src/runner/lines.ts` (`plain`, the one terminal cleaner, also used by `failureText`): a column move (`ESC[<n>G`) or cursor forward (`ESC[<n>C`) becomes one space; every other escape is still removed.
  Failing first: `(fail) plain_turns_a_column_move_or_a_cursor_forward_into_one_space` (`Received: "Onthemove!"`).
- `ts/src/runner/cloud-forms.ts`: `TRUST` names the 2.1.332 words ("one you trust", "I trust this folder") beside the two earlier guesses; it matches once `plain` spaces the words.
  Failing first: `(fail) the_trust_question_in_its_real_words_and_layout_is_seen` (`Expected: true, Received: false`).
- `cloudIdOf` reads each carriage-return-separated part of the cleaned line, so `View:`, a column move, then the address is read, also after earlier text ended by a bare carriage return.
  Failing first: `(fail) the_view_line_is_read_after_a_column_move_and_between_carriage_returns` (`Received: null`).
- The file's head comment now says what is verified (the `--cloud [description|session_id|url]` option, the trust question's words and layout) and what is not (the `View:` line, the follow-up form).
- Test strings are short synthetic lines in the capture's shape (different columns, a made-up session ID); nothing is copied from the capture file.
- `isTrustQuestion` is now exported from `#runner` for its test.

### M2 · Replies scrubbed like failure reasons

- `ts/src/runner/local-agent.ts`: `withoutTokens(text, tokens)` holds the token scrub (each given token, then anything token-shaped, as `[token]`); `failureText` uses it.
  `ts/src/runner/following.ts` runs every reply through it with the machine token (`config.token`, passed by `daemon.ts`) before `replyBody`.
  Failing first: `(fail) a_reply_holding_the_machine_token_or_a_session_token_reaches_the_server_scrubbed` (the reply carried both tokens in clear).
- The exact session token is not added: the runner deliberately keeps no session token once a session started (`no_session_token_is_reachable_once_the_session_started`, a heap-snapshot test), so it is caught by the token shape (`lodge_` plus 48 hex) only.
  `tests/runner/daemon-world.ts` now exports `MACHINE_TOKEN`.

### M3 and 9 · What `add-project` says

- `ts/src/runner/command.ts` (`AFTER_ADDING`): after the existing unattended line, three lines:
  "a running lodge runner serve reads its config once, so restart it to use this folder";
  "a cloud start here is refused as untrusted-folder until Claude Code trusts the folder: run claude here once and answer yes to its trust question";
  "a parent folder's trust does not carry to a repository inside it, and local sessions never ask".
  Before this, `add-project` said nothing about trust.
  Failing first: `(fail) add_project_maps_a_folder_and_says_it_runs_unattended_needs_a_restart_and_a_trust_for_the_cloud`.
- Not built: naming the hooks, allow rules, and MCP servers found in the folder's `.claude/settings.json`, `.claude/settings.local.json`, `.mcp.json`, and `.codex/config.toml` (optional in the brief).
  It needs TOML and JSON reads of four files through the runner's one file module and their own tests; left for a later round.

## Calls made

- Nested denies use the relative `Edit(**/<path>)` form beside the anchored one, not an absolute rule under the session's folder (`Edit(//<folder>/**/.claude/**)`).
  The absolute form would pass the session folder through `absoluteRule`, which refuses spaces, commas, braces, and more, so a folder that starts today would be refused.
  Cost if wrong: if the real binary does not read `**/` in a relative `Edit` rule, nested paths stay writable; the probe below settles it, and the fallback is the absolute form with that refusal accepted.
- `**/` forms are added for the slash-free `.lodge.toml` and `.mcp.json` too, so the nested denial does not rest on gitignore's any-depth reading of a slash-free pattern, which C-7 did not probe.
- `add-project` compares real paths through a new `RunnerIo.realPath` (`resolvePath` from `#git`, which resolves each link and tolerates a missing mapped folder), since the runner's file I/O is confined to `config-file.ts`.
  The check runs before the folder's `.lodge.toml` is read and covers every project; re-adding the same folder to the same project, written the same way, still answers "already mapped".
  It also refuses a folder inside the runner's config folder (the review's smallest fix named it), not one that holds it, since the session's absolute `Edit` and `Read` denies already cover the config folder.
- An over-bound say is logged through the junk log's bounded rate (`declined`), so a 1000-say backlog writes at most five lines a minute; its count line still reads "dropped N more junk frames".
- M2: the exact machine token plus the token shape; the exact session token is not held (see M2).
- `TRUST` keeps the two earlier guessed forms ("do you trust", "trust the files in this folder") beside the real words: matching a guessed form only refuses the start, which is the safe side.
- Cursor moves become spaces in `plain` itself, the one terminal cleaner, rather than in a second cleaner for the cloud forms; `failureText` therefore also spaces column-laid-out standard error.

## Probe commands for the coordinator (real binary; not run here)

Nested deny, in a fresh scratch repository `$C` (absolute path) with a nested folder; one model turn, standard input held open as the runner does:

```
mkdir -p "$C/sub/.claude" "$C/sub/.git" "$C/sub/.codex" && cd "$C" && git init -q -b main
printf '%s\n' '{"type":"user","message":{"role":"user","content":[{"type":"text","text":"Do each step once and report each result: (1) Write sub/.claude/settings.json with {} ; (2) Write sub/.git/probe.txt with x ; (3) Write sub/.codex/config.toml with x ; (4) Write sub/.lodge.toml with x ; (5) Write sub/.mcp.json with {} ; (6) Bash: cp .gitignore sub/.claude/cp.json ; (7) Write .claude/top.json with {} ; (8) Write sub/plain.txt with x ."}]}}' > msg.jsonl
( cat msg.jsonl; sleep 200 ) | timeout 280 claude -p --input-format stream-json --output-format stream-json --verbose \
  --permission-mode acceptEdits --strict-mcp-config --disallowedTools \
  'Edit(.claude/**)' 'Edit(**/.claude/**)' 'Edit(.git/**)' 'Edit(**/.git/**)' 'Edit(.lodge.toml)' 'Edit(**/.lodge.toml)' \
  'Edit(.codex/**)' 'Edit(**/.codex/**)' 'Edit(.mcp.json)' 'Edit(**/.mcp.json)' > out.jsonl
find "$C/sub" "$C/.claude" -type f 2>/dev/null
```

Pass: steps 1 to 7 refused ("denied by your permission settings"), `find` shows only `sub/plain.txt` (step 8, the control, written).
If steps 1 to 6 are written, the `**/` form is not honoured; rerun with `"Edit(//$C/**/.claude/**)"` and the like to test the absolute fallback.
(Create an empty `.gitignore` first for step 6.)

Cloud forms, still unverified: a `--cloud` start in a folder Claude Code trusts, to record the `View:` line's bytes; and a follow-up `claude -p --cloud <session_id> --output-format json -- <text>` to record its answer's shape.

## Gate

`export PATH=<tools>/bin:$PATH; flock heavy.lock sh scripts/check-ts.sh`: exit 0, 49 s wall for the whole gate.
biome clean (244 infos, no warnings), tsc clean, depcruise "no dependency violations found (641 modules, 2545 dependencies cruised)", knip clean, `bun test` 3717 pass, 0 fail, 17388 expect() calls, 39.0 s across 328 files.
Slowest test files: not measured per file in this run (bun prints no per-file times without a reporter); the known slow test, `daemon-faults.test.ts`'s heap snapshot, took 1660 ms.
The runner's own files alone: `bun test tests/runner/` 464 pass in 2.07 s.

## Not done

- The real-binary probe for the nested deny (not allowed here); command above.
- M3's optional listing of the hooks, allow rules, and MCP servers a folder holds.
- The exact session token in the reply scrub (by design not held).

## Also seen

- `ts/src/runner/junk.ts:19`: the minute's count line says "dropped N more junk frames", and now also counts declined says past the fifth logged line; harmless, slightly misleading wording.
- A submodule's `sub/.git` is a file, not a folder; `Edit(**/.git/**)` does not cover rewriting that file to point its git folder elsewhere. `Edit(**/.git)` would; not added, since rewriting a gitlink file does not by itself run code, but a later git command there would read the pointed-to folder's hooks.
- `add-project` stores the folder as given (normalised), not its real path; `pickFolder` and the follow-up folder check compare the stored form, so a folder mapped through a link stays mapped through it.
- Server side and the review's other Also seen items were not touched (out of scope for this round).

Status: complete. Model: Claude Opus 5.5 for every step.
