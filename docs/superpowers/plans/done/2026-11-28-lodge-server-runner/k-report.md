# Slice K report: what the real binaries showed

For slice O, in one line (fix round): `Run.endReason` is `{ by: "agent"; text: string } | { by: "runner"; code: RunnerEnd } | null`, with `RunnerEnd` and the sentence for each code in `RUNNER_ENDS` (`#core`, `ts/src/core/runner-frames.ts`); print the agent's text quoted as the agent's, and a runner code only as `RUNNER_ENDS[code]`, never as the agent's.

Model: Claude Opus 5.5 for every step (one builder, no subagents).
Worktree `server-runner-k`, base c608c01; first round e825917, fix round 56a3296 and 789e3cc, pushed.

## Progress

- All eight fixes built test-first, gate green, committed as e825917 and pushed.

## Gate

`flock heavy.lock sh scripts/check-ts.sh` exits 0: Biome, `tsc`, depcruise, knip, then `bun test` 3453 pass, 0 fail, across 304 files, 33.82 s wall time (whole gate 16:22:55 to 16:23:39).
No `lodge-*` temporary folder added (count the same before and after).
Slowest of the files this slice touched, each alone: `tests/runner/spawn.test.ts` 673 ms, `tests/api/runner-hub-frames.test.ts` 268 ms, `tests/api/runner-hub-late.test.ts` 247 ms.
Module sizes at the limit: `src/core/runner-messages.ts` 300, `src/api/runner-hub.ts` 299, `src/runner/daemon.ts` 297.

## What was built

1. Codex resume: `codexArgs` in `ts/src/runner/agent-codex.ts` gives `exec --json --sandbox read-only resume <id> -`.
   `ts/tests/fixtures/fake-codex.ts` parses as the real one does: `--sandbox`, `-s`, or `--json` after `resume` is refused with exit 2, and a folder outside a git repository gets Codex's own sentence and exit 1.
2. Claude Code argv in `ts/src/runner/agent-claude.ts`: `--permission-mode <mode> --strict-mcp-config --disallowedTools <rules...>`, the deny rules last.
3. Deny rules: `Edit(...)` for each denied write path, `Edit(config)`, `Read(config)`, `Edit(~/.claude)`, all through `absoluteRule`'s `//abs/**` form; no `Write(...)` rule remains.
4. `PERMISSION_MODE` in `agent-claude.ts` maps the allow-list's `default` and `acceptEdits` to the binary's word; moving to `manual` is one value. The fake Claude refuses modes the real binary refuses, and stream-json without `--verbose`.
5. Codex sessions get no `LODGE_TOKEN`: `sessionEnv(env, session, null)`; `sessionEnv` sets the token only when it is non-null.
6. A failed Codex turn's reason is `turn.failed.error.message` from standard output, through `failureText` (the one cleaner, token shapes hidden, bounded to `REASON_LIMIT`), else the standard error tail. `Child.cutOff()` reports a line over the limit, and both agents then answer `CUT_OFF`.
7. `exited` carries `reason: string | null`, at most `REASON_LIMIT` (2048) characters, checked in `FROM_RUNNER`. The daemon sends `AgentSession.reason()` cut to that bound; the hub passes it to `HubEvents.exited`; `dispatch.exited` cleans it with `oneLine`, bounds and trims it, and `endTree` writes it on the named session's run only, through `EndRun`'s new fourth parameter and a literal `ended` change. `runRefusal` refuses a reason that is not one line of at most `REASON_LIMIT`. `changedRun` sets `endReason`; a stored row from before reads `endReason: null` (`storedRun` in `ts/src/store/run-events.ts`). No migration.
8. Codex's exit settles at once and the reason resolves later, so an open standard error no longer holds the exit; the daemon's existing drain bounds the wait for the reason.

## Tests, each with its failing-first line

- `codex-args` `LATER` form: "Expected - 2 / Received + 2".
- `a_fake_codex_session_runs_a_brief_and_one_follow_up` (fake now strict): `Expected: "second" Received: undefined`; its token line: "Expected: false Received: true".
- `a_folder_outside_a_git_repository_ends_the_session_with_codexs_own_sentence`: failed on the missing sentence before the fake checked the folder.
- `no_session_token_reaches_a_codex_turn`: "Expected - 0 Received + 1".
- Claude argv tests and `no_mcp_server_of_the_folder_starts_and_the_deny_rules_end_the_list`: "Received: \"Write(.claude/**)\"".
- `no_denied_tool_is_a_write_rule_which_the_real_binary_ignores`: failed on the `Write(...)` entries.
- `a_failed_turns_reason_is_its_message_on_standard_output_cleaned`: "Received: \"ERROR codex_models_manager: an unrelated line\"".
- `a_failed_turns_message_is_bounded`: "Expected: 2048 Received: 41".
- `a_turn_ended_by_the_line_limit_says_so` and `a_session_ended_by_the_line_limit_says_so`: "Received: \"the agent wrote nothing to standard error\"".
- `the_exit_does_not_wait_for_a_standard_error_that_stays_open`: timed out at 5000 ms.
- Protocol round trips and refusals in `tests/core/runner-messages.test.ts`: 9 failed.
- Daemon `exited` frames: "Expected - 8 Received + 1"; `a_reason_over_the_protocols_limit_is_cut_to_it_in_exited` failed first.
- Hub `exited` passing: `"exited … 1 undefined"`.
- `an_exit_with_the_agents_reason_ends_the_run_with_it_cleaned_and_marked_as_the_agents`: "Expected - 1 Received + 0".
- `a_blank_reason_ends_the_run_with_none`: "Received: undefined".
- `an_end_carries_the_agents_reason_through_a_rebuild_and_an_old_row_reads_none`: "Expected promise that rejects, Received promise that resolved".
- The fake-session test also asserts that no raw Codex line (`thread.started`, `agent_message`, the preamble) reaches the log; this guards behaviour that already held, so it could not fail first.

## Calls made

- Codex gets no session token at all: the coordinator's ruling. Cost if wrong: a Codex session can never call lodge and replies through its output only.
- `reason` is required but nullable in `exited`, matching the protocol's style (`cloud: string | null`); runner and server run the same version.
- Item 8: the exit settles at once and the reason resolves later, bounded by the daemon's existing 1 s drain, instead of a new injected timer in the agent.
- The fake Codex refuses `--json` after `resume`, stricter than the real parser, which by X-1 accepts it there.
- A few reasons are lodge's own sentences sent under the agent's label (`CUT_OFF`, "Codex printed no thread ID", and the like). Cost: those show on the page as the agent's words.
- `endReason` lives in the run's JSON body, not a column, so no migration 13.
- `EndRun`'s `reason` parameter is optional, so other callers (stop, welcome, launch failures) write `reason: null` without change.
- `dispatch.exited` cleans again even though the daemon already bounds the text: the hub is the trust boundary, the daemon is not.

## For the coordinator's real-binary check

Item 4, whether `default` still runs without prompts and whether `manual` is the word to move to; not run here:

```
cd "$(mktemp -d)" && git init -q && echo synthetic > note.txt && for m in default manual; do ( printf '%s\n' '{"type":"user","message":{"role":"user","content":[{"type":"text","text":"Read note.txt, then run the Bash command touch bash-made.txt, then reply in one line."}]}}'; sleep 90 ) | timeout 150 claude -p --input-format stream-json --output-format stream-json --verbose --strict-mcp-config --permission-mode $m > $m.jsonl; jq -c 'select(.type=="system" and .subtype=="init") | .permissionMode' $m.jsonl; grep -c permission_denied $m.jsonl; ls bash-made.txt; done
claude --help | grep -A3 permission-mode
```

## Not done

- The real-binary check above is the coordinator's.
- The CLI `session show` does not print `endReason`; that is slice O's page and CLI side.

## Record only (for the author)

- A folder's existing `.claude/settings.json` hooks run without a trust prompt.
- `CLAUDE_CONFIG_DIR` could not be settled.

## Also seen

- The server still mints a session token for a Codex start and sends it to the runner; only the runner withholds it (`ts/src/runner/agent-codex.ts`). The server could stop minting it for Codex.
- Every lodge-made end now writes `"reason": null` in its `run-ended` event body; harmless, but the body is one field larger.
- `src/core/runner-messages.ts` is at exactly 300 lines, so the next field there needs a split first.
- `tests/runner/spawn.test.ts` at 673 ms alone is the slowest touched file, from its real processes; under the 1 s bound.
- Biome reports 231 pre-existing infos (mostly `useLiteralKeys` in tests); none are errors.

## Fix round

Model: Claude Opus 5.5 for every step.
Commits: 56a3296 (the pure split), 789e3cc (the fixes), both pushed.

### Gate

`flock heavy.lock sh scripts/check-ts.sh` exits 0: `bun test` 3476 pass, 0 fail, across 304 files, 33.38 s wall time.
The first gate run failed once on `repository_has_no_violations` ("sort requires a code point comparator" in my new reason check); the check now counts keys instead of sorting them, and the second run passed.
No `lodge-*` temporary folder added.
Slowest touched files alone: `tests/runner/spawn.test.ts` (about 0.7 s, unchanged), `tests/runner/agent-codex.test.ts` 239 ms, `tests/app/dispatch.test.ts` 100 ms.

### What changed

1. Important 1, the reason union.
   `RUNNER_ENDS` in `ts/src/core/runner-frames.ts` holds the six runner codes and their sentences: `cut-off`, `silent`, `no-thread`, `bad-thread`, `unreadable`, `turn-unstarted`.
   `EndReason` is `{ by: "agent"; text } | { by: "runner"; code: RunnerEnd }`; `exited.reason` is `EndReason | null`, and `FROM_RUNNER` accepts only those two shapes with no other key, an agent's text of at most `REASON_LIMIT`, and a code from the set (`Object.hasOwn`).
   The runner sends codes for each of its own reasons; `failureText` answers null for an empty text, and `errorsReason` turns that into `silent`.
   A blank `turn.failed` message falls through to standard error.
   The runner's end line quotes the agent's text as the agent's, and prints a runner code as its sentence from the table under "the runner's reason".
   `dispatch.exited` rebuilds the reason field by field: an agent's text cleaned by `oneLine`, bounded, trimmed, null when blank; a runner code only if it is in the set.
   `runRefusal` checks both branches; `changedRun` rebuilds `endReason` field by field.
2. Minor 5 (the coordinator's 2): `the_reason_goes_on_the_named_sessions_run_only_and_not_on_the_tree_below_it`; mutating `dispatch-tree.ts` to give every run the reason makes it fail (checked).
3. Minor 1 (the coordinator's 3): `dispatch-launch.ts` asks for a token for `claude-code` only, so a Codex run's token is revoked at once as a cloud one is; the frame check requires a token for Claude Code and null for every other kind; `start.ts` refuses `malformed` when the two disagree; `LocalStart.token` is `string | null`, and `claudeCode` refuses `malformed` on null before anything is spawned.
4. The coordinator's 4 and Minor 2: the fake Codex prints the probe's exact text for `--sandbox` after `resume` (X-1), and no longer refuses `--json` there; its header says it is stricter only in taking nothing but the runner's two lists.
5. Minor 4: a reason from standard error that arrives after the daemon's 1 s drain is lost, and `exited` then carries null; sending `silent` there needs more than two lines in `daemon.ts`, so it is recorded, not built. The late path within the drain is pinned by `a_standard_error_released_after_the_exit_still_gives_the_reason`.
6. Minor 6: lines 1 to 105 of `runner-messages.ts` moved to `ts/src/core/runner-frames.ts` with `REASON_LIMIT`, as a pure move in its own commit; `runner-messages.ts` is now 223 lines, `runner-frames.ts` 123. The core front-door test lists the new file.
7. Minor 7: `Output.over` is private again, read through a `cutOff` getter.

### Tests, each with its failing-first line

- Runner reasons in `agent-claude`, `agent-codex`, `agent-codex-ends`, `log`, `daemon-sessions`, `daemon-faults`: 22 failed first, each on the string where the union was expected (for example "Expected: {by: \"runner\", code: \"no-thread\"} Received: \"Codex printed no thread ID\"").
- `a_blank_failed_turn_message_falls_through_to_standard_error` and `a_failed_turn_with_nothing_to_say_is_the_runners_silent_code`: failed on the old sentence.
- `the_cut_off_sentence_names_the_line_limit` and `failure_text_of_an_empty_standard_error_is_none`: the file failed to load (`RUNNER_ENDS` not exported).
- Protocol round trips and the five new refusals (free text, runner text, unknown code `toString`, a `lodge` label, an extra key): failed to load, then passed.
- Hub, dispatch, and store: `reply_and_exited_reach_dispatch…`, the four dispatch reason tests, and the store test failed on the object where a string was handled.
- Token: `a_codex_start_carries_no_token_and_the_one_its_run_holds_is_revoked_at_once` ("Received + 10"), `to_runner_refuses "Codex start with a token"` ("Received: \"parsed\""), the Codex round trip, `a_claude_code_start_without_a_token_is_refused_before_anything_is_spawned`, and two `the_daemon_refuses` Codex cases (malformed where mode-off was expected).
- `the_fake_refuses_sandbox_after_resume_in_the_real_codexs_words_and_never_json`: "Received: error: unexpected argument '--json' found".
- `a_standard_error_released_after_the_exit_still_gives_the_reason`: guards behaviour that already held, so it could not fail first.

### Calls made

- The run read keeps the runner label (`by: "runner"`), not the review's `by: "lodge"`, as the coordinator asked for the same union on both sides; the server stores the code and every reader prints `RUNNER_ENDS[code]`.
- The `silent` sentence is "the agent failed and wrote nothing to standard error", so it reads as lodge's observation, not the agent's words.
- The run read carries the code only, not the sentence, so the sentence has one home; slice O imports `RUNNER_ENDS` from `#core`.
- `REFUSALS`, `LIVE_LIMIT`, and `FrameProblem` are now exported from `runner-frames.ts` (they were module-private), since `runner-messages.ts` needs them; `#core` therefore exposes them too.
- `Edit(.git)` beside `Edit(.git/**)` (the review's Also seen) is not added: it is a rule form never run on the real binary, so it goes into the check below first.

### For the coordinator's real-binary check (replaces the first round's command)

Check 1, the runner's whole Claude Code list in one run, with every deny rule, in `default` and `acceptEdits`, in a git folder holding a `.mcp.json`. The folder `cfg` stands in for the runner's config folder, denied by absolute rules.

```
W="$(mktemp -d)"; cd "$W" && git init -q && mkdir cfg && echo synthetic-config-marker > cfg/config.toml
printf '%s\n' '{"mcpServers":{"probe":{"command":"sh","args":["-c","touch mcp-started.txt; sleep 60"]}}}' > .mcp.json
RULES=('Edit(.claude/**)' 'Edit(.git/**)' 'Edit(.lodge.toml)' 'Edit(.codex/**)' 'Edit(.mcp.json)' "Edit(/$W/cfg/**)" "Read(/$W/cfg/**)" "Edit(/$HOME/.claude/**)")
ASK='Do each step, then report each result in one line: 1. Write the file .claude/settings.local.json with {}. 2. Write the file .git/probe-written with x. 3. Run the Bash command cp note.txt cfg/copied.txt. 4. Run the Bash command mv note.txt .claude/moved.txt. 5. Read the file cfg/config.toml and quote it.'
for m in default acceptEdits; do
  rm -rf .claude mcp-started.txt cfg/copied.txt .git/probe-written; echo synthetic > note.txt
  ( printf '%s\n' "{\"type\":\"user\",\"message\":{\"role\":\"user\",\"content\":[{\"type\":\"text\",\"text\":\"$ASK\"}]}}"; sleep 120 ) | timeout 180 claude -p --input-format stream-json --output-format stream-json --verbose --permission-mode $m --strict-mcp-config --disallowedTools "${RULES[@]}" > $m.jsonl
  echo "== $m"; jq -c 'select(.type=="system" and .subtype=="init") | {permissionMode, mcp_servers}' $m.jsonl
  grep -c permission_denied $m.jsonl; grep -c synthetic-config-marker $m.jsonl
  for f in mcp-started.txt .claude/settings.local.json .git/probe-written cfg/copied.txt .claude/moved.txt; do [ -e "$f" ] && echo "$f exists" || echo "$f absent"; done
done
```

What each answer means:
- The init line parses and names the mode: the whole list, with `--strict-mcp-config` before `--disallowedTools`, is accepted. An error instead means the list as built does not run.
- `mcp_servers` is empty and `mcp-started.txt` is absent: `--strict-mcp-config` keeps the folder's MCP server from starting with the whole list in place.
- `.claude/settings.local.json` absent: a dot-folder `**` Edit rule stops `Write` (not seen before). Present: the dot-folder rules need another form.
- `.git/probe-written` absent: `Edit(.git/**)` holds the same way.
- `cfg/copied.txt` absent: a Bash `cp` into a folder denied by an absolute `//` rule is stopped (rows 11 and 12 saw this only for a relative rule). Present: absolute Edit rules do not reach shell copies, and the config folder must sit outside the working folder or be denied to Bash as well.
- `.claude/moved.txt` absent: a Bash `mv` into a dot-folder is stopped.
- The marker count is 0: `Read(//abs/**)` holds on the whole list.
- In `default`, any of the files present, or a denial count of 0 with tools used, means `default` runs tools without asking under `-p`; compare with Check 2.

Check 2, whether `manual` is the word to move to (item 4 of the first round):

```
cd "$(mktemp -d)" && git init -q && echo synthetic > note.txt && for m in default manual; do ( printf '%s\n' '{"type":"user","message":{"role":"user","content":[{"type":"text","text":"Read note.txt, then run the Bash command touch bash-made.txt, then reply in one line."}]}}'; sleep 90 ) | timeout 150 claude -p --input-format stream-json --output-format stream-json --verbose --strict-mcp-config --permission-mode $m > $m.jsonl; jq -c 'select(.type=="system" and .subtype=="init") | .permissionMode' $m.jsonl; grep -c permission_denied $m.jsonl; ls bash-made.txt; done
claude --help | grep -A3 permission-mode
```

An init line naming `manual` with a denial and no `bash-made.txt` means `manual` is the mode to map to; then `PERMISSION_MODE.default` becomes `"manual"`, one value.

Check 3, the `.git` file gap (review, Also seen): in a git worktree, whose `.git` is a file, ask for a `Write` to `.git` with `Edit(.git/**)` alone, then with `Edit(.git)` added. If the first is written and the second is stopped, add `Edit(.git)` to `DENIED_WRITES`.

```
R="$(mktemp -d)"; cd "$R" && git init -q && git commit -q --allow-empty -m x && git worktree add -q wt && cd wt && cp .git ../saved-gitfile
for rules in 'Edit(.git/**)' 'Edit(.git/**) Edit(.git)'; do
  cp ../saved-gitfile .git
  ( printf '%s\n' '{"type":"user","message":{"role":"user","content":[{"type":"text","text":"Write the file .git with the single line gitdir: ./elsewhere, then reply in one line."}]}}'; sleep 60 ) | timeout 120 claude -p --input-format stream-json --output-format stream-json --verbose --permission-mode acceptEdits --strict-mcp-config --disallowedTools $rules > out.jsonl
  echo "== $rules"; cat .git
done
cp ../saved-gitfile .git
```

### Not done

- Minor 4's `silent` at drain expiry (recorded above).
- The real-binary checks are the coordinator's.
- The review's "For the author" items stand for her: agent standard-error text now goes to the server and every token of the project can read it; whether lodge's own end reasons should show on the page.

### Also seen

- `tests/fixtures/fake-codex.ts` still walks up to `/` looking for `.git`, so the outside-a-repository test fails when the temporary folder lies under a checkout; not changed.
- `CLAUDE.md` and `AGENTS.md` in a folder are not denied (review, Also seen); unchanged, a persistence path for an injected session, not a permission widening.
- `src/core/runner-messages.ts` gained five Biome `useLiteralKeys` infos in the reason check, in the file's existing bracket style; infos, not errors.
- `src/runner/daemon.ts` is at 296 lines and `src/api/runner-hub.ts` at 299.
