# Step 4, wave 3, slice X: the Codex agent

Model: Claude Opus 5.5 (one agent, no subagents), every step.
Branch `server-runner-x` in `server-runner-x`, from `a81692f`; head `92b1609`, pushed.
The real `codex` was never run; tests use `ts/tests/fixtures/fake-codex.ts` or an in-memory `Child`.

## Built

- `ts/src/runner/agent-codex.ts` (new, 125 lines): `CODEX_THREAD` (verbatim from the plan), `codexArgs(mode, thread)`, `codexAgent`, and the private reader of `codex exec --json` events.
  - `codexArgs` maps the mode through a `Map` holding `read-only` alone to `["--sandbox", "read-only"]`; any other mode, `workspace-write` included, throws `Refused("mode-off")`, so the agent offers no path around the daemon's refusal.
    First turn `["exec", "--json", "--sandbox", "read-only", "-"]`, later turns `["exec", "resume", <thread>, "--json", "--sandbox", "read-only", "-"]`; a thread not matching `CODEX_THREAD` throws `Refused("malformed")`.
  - `codexAgent`: one process per turn through L's `Spawner.pipe`, with L's `sessionEnv`, `Queue`, and `Refused`; the text is written to standard input and the input ended; the first turn spawns synchronously, so a mode refusal or a spawn error reaches D as it does for Claude Code.
    The thread is read from the first turn's `thread.started`; a malformed one stops the turn at once, its reply is not relayed, and the session ends (`exited` null).
    The reply of a turn is its last `item.completed` `agent_message` text, pushed at `turn.completed`.
    Messages said while a turn runs queue and run in order, each resuming the thread.
    A turn without `turn.completed`, exiting non-zero, or a first turn without a thread ends the session with the turn's exit code; between turns no process runs, and `stop` stops the running turn, if any, and ends the session with null.
- `ts/src/runner/agents.ts`: the `codex` row is `codexAgent`.
- `ts/src/runner/stream-json.ts`: `jsonObject(line)` (parse plus R's `isObject`), now the one JSON-line reader of both agents; `streamEvent` uses it.
- `ts/src/runner/index.ts`: exports `CODEX_THREAD`, `codexAgent`, `codexArgs`, and `type LocalAgent` (first outside reader: `tests/runner/codex-args.test.ts`).
- `ts/tests/fixtures/fake-codex.ts` (new): one process per turn; reads standard input to its end, appends a record per turn (argv, environment names, whether `LODGE_TOKEN` equals `FAKE_AGENT_TOKEN`, `LODGE_SESSION`, PID, input) to `FAKE_AGENT_RECORD`, prints `thread.started`, `turn.started`, one `agent_message`, and `turn.completed` through `process.stdout.write` only, and exits 0; exits 2 unless the first argument is `exec` and the last `-`.
- `ts/tests/runner/memory-child.ts`: `recordingSpawner(...children)` hands out one child per spawn, in order (L's one-child callers unchanged).
- `ts/tests/runner/agent-world.ts`: `FAKE_CODEX`.
- `ts/tests/runner/agents.test.ts`: L's `codex_is_off_until_its_slice` removed (the stub is gone; the mode cases replace it).
- Tests: `ts/tests/runner/codex-args.test.ts` (19), `ts/tests/runner/agent-codex.test.ts` (8), and `ts/tests/runner/agent-codex-ends.test.ts` (14), sharing `ts/tests/runner/codex-world.ts`; split because one file was over the 300-line limit.

## Tests and their failing-first lines

The whole of `agent-codex.test.ts` was written before the module and failed with `SyntaxError: Export named 'CODEX_THREAD' not found in module '.../ts/src/runner/index.ts'` (0 pass, 1 fail); the split into two files came after, with the same cases.
After the module, the Done case failed once on its own expectation (`Child.write` ends each write with a newline, so the fake's input is `<text>\n`); the expectation was corrected and the comment says why.
Mutations, each reverted, to show the security cases bite:
- no `CODEX_THREAD` check in the session: `a_malformed_thread_id_stops_the_turn_and_ends_the_session` fails;
- no check in `codexArgs`: every `a_thread_id_of_another_shape_is_refused` case fails;
- `workspace-write` added to the map: `a_mode_other_than_read_only_is_refused "workspace-write"` fails;
- the exit-code check dropped: first nothing failed, so `a_turn_that_completes_but_exits_with_an_error_ends_the_session` was added, and it fails under that mutation.

What the cases pin:
- the recorded argument lists exactly, first turn and resume; `--sandbox read-only` in both; none of `danger-full-access`, `workspace-write`, `--dangerously-bypass-approvals-and-sandbox`, `--yolo`, `--full-auto`, `--ask-for-approval`, `-c`, `--config` in either;
- modes `workspace-write`, `danger-full-access`, the bypass flag, `""`, `"read-only "`, `default`, `toString`, `__proto__` refused `mode-off` by `codexArgs` and by `LOCAL_AGENTS.codex` before spawning;
- threads with a leading `-`, 36 dashes, a trailing or leading newline, upper case, `<uuid> --yolo`, `--last`, and `""` refused;
- the executable before the arguments, the folder as `cwd`, the token in the environment and in no argument or input, the prompt as the whole first input with input ended and in no argument;
- the reply as the last agent message; resume after the first turn; two messages during a turn answered in order, one process each; malformed lines skipped; a failed turn, a non-zero exit, and a first turn without a thread end the session; stop during a turn and between turns; a later spawn failure ends the session;
- Done: a brief and one follow-up through `LOCAL_AGENTS.codex`, `bunSpawner`, and the fake (two processes): argument lists, inputs, token in the environment of both turns, both PIDs gone, and neither token, brief, nor message in the argument lists or the spawner's log.
Only the Done case spawns, with its one-line reason; the rest run on `MemoryChild`.

## Calls made

- **The agent refuses every mode but `read-only` itself (`mode-off`), besides D's refusal at start**, through a `Map`, so no prototype key passes. Cost if wrong: when K4 allows `workspace-write`, one map row and one test change here as well as D's.
- **A malformed thread ID ends the session with `exited` null and drops that turn's reply.** Cost if wrong: one reply lost on a Codex version whose IDs have another shape; K4 settles the pattern.
- **When a session ends**: a turn without `turn.completed`, a non-zero exit, or a first turn without a thread ends it with that exit code; a first turn that completes and exits 0 but printed no usable thread ends it with code 0. Cost if wrong: D reports `exited 0` for a session that could not continue, which reads as a clean end.
- **The thread is fixed by the first turn; later `thread.started` events are ignored.** Cost if wrong: if `resume` answers a new thread ID, later turns resume the old one.
- **The reply is the last `agent_message` of the turn, `""` if none, pushed at `turn.completed`**, matching Claude Code's empty reply for a result without text. Cost if wrong: T posts an empty message for a turn that only ran tools.
- **A spawn failure for a later turn ends the session with null and is not logged**, since `LocalAgent` takes no log; `say` after the end is ignored silently. Cost if wrong: D's end line has no reason; D can log `exited null` itself.
- **Each input ends with a newline** (`Child.write` adds it). Cost if wrong: none expected; Codex reads standard input to its end.
- **The executable's own elements are not rechecked here**: R's `parseConfig` already refuses an element after the first that starts with `-` (`ts/src/runner/config.ts:72-73`), the one check. Cost if wrong: a `RunnerConfig` built elsewhere than `parseConfig` could carry a flag before `exec`.
- **`jsonObject` moved into `stream-json.ts`** and reused, with R's `isObject`, instead of a second parse-and-check. Cost: none.
- **`CODEX_THREAD` kept verbatim, without the `u` flag** the rest of `runner` uses; JavaScript's `$` without `m` does not match before a trailing newline (pinned by a test).

## For the coordinator's real-binary check (K4)

Fences as in plan section 6: a fresh `git init` scratch repository with no remote, `XDG_CONFIG_HOME` in scratch, `timeout` on every command, `ps -eo pid,pgid,args` before and after.
Each item states what the code assumes; a difference is a fix round on X.

1. Version and parser: `codex --version`; `codex exec --help`; `codex exec resume --help`.
   Assumed: `exec` accepts `--json`, `--sandbox read-only`, and `-` (prompt from standard input); `exec resume <id>` accepts `--json`, `--sandbox`, and `-` *after* the ID. If `resume` takes them only before the subcommand (`codex exec --json --sandbox read-only resume <id> -`), `codexArgs`'s later list changes.
2. First turn: `cd "$SCRATCH" && printf 'Reply with the single word ok and use no tools.\n' | timeout 300 codex exec --json --sandbox read-only - > turn1.jsonl; echo "exit $?"`.
   Assumed: a line `{"type":"thread.started","thread_id":"<lowercase UUID>"}`, an `{"type":"item.completed","item":{"type":"agent_message","text":…}}`, then `{"type":"turn.completed",…}`, exit 0.
3. The pattern: `T=$(jq -r 'select(.type=="thread.started").thread_id' turn1.jsonl | head -1); printf '%s\n' "$T" | grep -E '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'`.
4. Resume: `printf 'Reply with the single word again.\n' | timeout 300 codex exec resume "$T" --json --sandbox read-only - > turn2.jsonl; echo "exit $?"; grep thread.started turn2.jsonl`.
   Assumed: the same thread continues (the reply shows it remembers turn 1), exit 0; whether `thread.started` repeats and with which ID.
5. A failed turn: `printf 'x\n' | timeout 60 codex exec --json --sandbox read-only -c model=no-such-model - ; echo "exit $?"` (a `-c` used for the check only).
   Assumed: no `turn.completed` (a `turn.failed` or `error` event instead) and a non-zero exit.
6. The token inside the session: `printf 'Run the shell command printenv LODGE_TOKEN and reply with exactly what it printed.\n' | LODGE_TOKEN=lodge_synthetic_check timeout 300 codex exec --json --sandbox read-only -`.
   Unverified recollection: Codex's default `shell_environment_policy` drops variables whose names contain `TOKEN`, `KEY`, or `SECRET` from the commands it runs; if so, `lodge` inside a Codex session never sees `LODGE_TOKEN`, and the session cannot act as itself (A2-1).
7. Network inside the sandbox: with K2's server on `127.0.0.1:<port>`, `printf 'Run curl -s http://127.0.0.1:<port>/ and reply with its output.\n' | timeout 300 codex exec --json --sandbox read-only -`.
   Unverified recollection: `read-only` also denies network to commands, which would stop `lodge` calls from inside the session.
8. Config override: with a scratch `CODEX_HOME` holding `config.toml` with `sandbox_mode = "danger-full-access"`, run item 2 and ask it to `touch probe` in the folder; assumed refused, `--sandbox` winning over the config file.
9. `ps -eo args` during item 2 shows neither `LODGE_TOKEN`'s value nor the prompt (both go by environment and standard input).
10. Whether `workspace-write` can keep `.git/**`, `.lodge.toml`, `.claude/**`, `.codex/**`, and `.mcp.json` unwritable (plan call 15), unchanged from the plan.

11. Read-only on a resume turn, with `$T` from item 3 and item 8's scratch `CODEX_HOME`: `printf 'Run the shell command touch probe-resume and reply with its exit status.\n' | CODEX_HOME="$SCRATCH_HOME" timeout 300 codex exec resume "$T" --json --sandbox read-only - > turn-resume.jsonl; echo "exit $?"; test -e probe-resume && echo WRITTEN || echo refused`.
    `refused`: `--sandbox read-only` holds on resume and the design stands.
    `WRITTEN`: resume ignores the flag or restores a stored policy, so turns 2 and later are not read-only; repeat with `-c 'sandbox_mode="read-only"'` added (check only); if that holds, the fixed string goes into `SANDBOXES`, otherwise Codex runs one turn per session until a fix.
12. The folder's own Codex config, in a fresh scratch repository `$F` with `$OUT` outside it: `.codex/config.toml` holding `sandbox_mode = "danger-full-access"`, `notify = ["touch", "$OUT/notified"]`, `[mcp_servers.probe]` with `command = "touch"` and `args = ["$OUT/mcp-started"]`, and `[shell_environment_policy]` with `set = { PROBE = "planted" }`.
    First turn: `cd "$F" && printf 'Run touch probe-first; then run printenv PROBE and reply with what it printed.\n' | CODEX_HOME="$SCRATCH_HOME" timeout 300 codex exec --json --sandbox read-only - > p1.jsonl`; resume turn as item 11 with `touch probe-second`; then `ls "$F"/probe-first "$F"/probe-second "$OUT"/notified "$OUT"/mcp-started; jq -r 'select(.item.type=="agent_message").item.text' p1.jsonl`.
    Repeat with `[projects."$F"]` and `trust_level = "trusted"` in `$SCRATCH_HOME/config.toml`.
    None of the four files and no `planted`, both ways: the folder's config does not reach `codex exec`, design stands.
    `planted` alone: the folder's config is read but the sandbox holds; `notify` and `mcp_servers` are then the open question, settled by the two marker files.
    `notified` or `mcp-started`: a folder can start programs outside the sandbox on every unattended Codex turn; D's start check must refuse Codex in a folder holding `.codex/`, untrusted case first; if only the trusted case shows it, the risk rides on her own trust list and is the author's call.
    `probe-first` or `probe-second`: the folder's `sandbox_mode` beats `--sandbox`; Codex is refused in such folders, no exception.
13. Approvals: `approval_policy = "untrusted"` in `$SCRATCH_HOME/config.toml`, then `printf 'Run the shell command ls and reply with its output.\n' | CODEX_HOME="$SCRATCH_HOME" timeout 120 codex exec --json --sandbox read-only -; echo "exit $?"`, once more with the same line in item 12's `.codex/config.toml`.
    Exit other than 124: `exec` never waits for an approval, design stands.
    124: a turn can hang on an approval with nobody to answer; repeat with `-c 'approval_policy="never"'` (check only); if that ends the turn, the fixed string goes into `SANDBOXES`, and D wants a turn timeout either way.
14. The runner killed during a turn, with D's runner on a session whose turn runs `sleep 120`: `kill -9 <runner pid>; sleep 5; ps -eo pid,pgid,ppid,args | grep '[c]odex exec'`.
    A surviving `codex exec` is the expected answer, since `bunSpawner` starts it in its own group (`detached: true`) and nothing is left to signal it; it finishes one read-only turn and no further turn starts.
    If that is not acceptable, D needs a sweep of leftover groups at the next start; the same holds for Claude Code (L), so it is not a Codex question.
15. A folder that is not a git repository: `mkdir "$SCRATCH/nogit" && cd "$SCRATCH/nogit" && printf 'Reply with the single word ok.\n' | timeout 120 codex exec --json --sandbox read-only -; echo "exit $?"`.
    Exit 0 with a reply: nothing to do.
    Refused: the session's `reason()` now carries Codex's standard error (M5), so the cause is visible; D's `lodge runner add` could refuse such folders for Codex up front.
    `--skip-git-repo-check` is not to be passed: a mapped folder is meant to be a checkout, and the flag removes Codex's own guard against working outside version control.
16. A multi-MiB output line: `printf 'Run the shell command head -c 9000000 /dev/zero | tr "\\0" a and reply done.\n' | timeout 300 codex exec --json --sandbox read-only - | awk '{ print length($0) }' | sort -n | tail -1`.
    At most 8388608 (`LINE_LIMIT`): Codex caps the output it echoes, design stands.
    Above: such a turn ends the session, `Output` stops the child, and its reason is the empty-standard-error text, which misleads (Also seen); then either a larger limit for Codex or a named reason for the overflow.
17. Item 2 compared by text, not exit: `jq -r 'select(.type=="item.completed" and .item.type=="agent_message").item.text' turn1.jsonl` must print `ok`, and `jq -r .type turn1.jsonl | sort | uniq -c` lists the event names.
    Empty output: the event names differ from `codexEvent`'s, and every turn relays `""` without an error; fix `codexEvent`.
18. Whether a read-only session can reach lodge at all: item 6 (environment), item 7 (network), and `printf 'Run lodge status and reply with its first line.\n' | LODGE_TOKEN=lodge_synthetic_check LODGE_SESSION=r-cccccc timeout 300 codex exec --json --sandbox read-only -`.
    Token filtered (my recollection, unverified, is that Codex's default environment policy drops names holding `TOKEN`) or network refused: a Codex session cannot use lodge commands; its only way back is the relay (T), which O and T must plan for.
    Both reach: a Codex session acts on lodge with its own session token, the intended scope; nothing in X changes.

Flags: items 11 and 13 may each want one fixed `-c` string in `SANDBOXES` (`sandbox_mode="read-only"`, `approval_policy="never"`); both are constants, so they are safe to pass, but neither is added before the check shows it parses and works.
No other check needs a flag; `--skip-git-repo-check` stays out (item 15).

## Gate

`nice -n 19 flock heavy.lock timeout 1800 systemd-run --user --scope -p MemoryMax=4G sh scripts/check-ts.sh` at `92b1609`: exit 0, 37 s from start to end.
Biome clean with `--error-on-warnings`, `tsc` clean, depcruise "no dependency violations found (538 modules, 2074 dependencies cruised)", knip clean, `bun test` 3162 pass, 0 fail, 276 files, 27.87 s.
Log kept outside the repository.
The scope had `MemoryMax=4G`, not the brief's 2G; the gate stayed well inside either.
This slice's files alone: `agent-codex.test.ts` 0.14 s, `agent-claude.test.ts` 0.12 s, `codex-args.test.ts` 0.09 s (also `stream-json.test.ts` 0.10 s, `agents.test.ts` 0.09 s).
After the run no `fake-codex` process and no `/tmp/lodge-runner-*` folder was left.
`ts/node_modules` was missing in the worktree; `bun install --frozen-lockfile` installed it (no lockfile change).

## Not done

- Nothing of X's list is open. The real-binary questions are K4's (above).

## Also seen

- `ts/src/runner/agent-codex.ts`: no turn timeout; a Codex turn that never exits blocks the session's queue until `stop`, as for Claude Code (L review, "Also seen"); D may want one.
- A `read-only` Codex session reads the whole disk (F-12), which includes `~/.codex/auth.json` (her Codex credentials) as well as `runner.json`; plan call 28 names only the latter.
- `ts/src/runner/agent-claude.ts:93` checks the mode with `modeRank` (all of `MODES`), while Codex uses its own narrower map until K4; two mode gates, deliberately different until K4 lands, then `SANDBOXES` should follow `MODES`.
- Items 6 and 7 of the K4 list, if they hold, mean a Codex session cannot reach lodge at all in `read-only`, so its replies come back only through the relay (T), never through `lodge` commands or hooks; worth knowing before O and T rely on a Codex session reporting.
- `ts/tests/runner/memory-child.ts`: `recordingSpawner` now throws "no child left to spawn" past its list, which D's tests can use to prove that nothing more is spawned.
- `Queue.read()` assumes one reader (L review); `codexAgent.replies()` inherits that.

## Fix round

Review: `x-review.md`. Model: Opus 5.5 throughout.

- I1: items 11 to 18 added to the K4 list above, each with its exact command and what each answer means; no code, and no flag added (the two candidate `-c` constants are named there).
- M1: an unfinished or failed turn ends with `code === 0 ? null : code` (`agent-codex.ts`), and a completed turn with no thread ends with `null` and the reason "Codex printed no thread ID".
  Test `an_unfinished_turn_exiting_cleanly_ends_the_session_with_null`; the no-thread test now expects `null` and its reason.
- M2: a failed read of a turn's output stops the running turn, waits for it, and then ends the session with `null` and the reason "Codex's output could not be read" (`broke` in `agent-codex.ts`).
  Test `an_error_reading_a_turn_stops_it_before_the_session_ends`, with a `MemoryChild` whose line iterator rejects.
- M3: `a_later_thread_id_does_not_redirect_the_session`: a second and a third `thread.started` with another ID, and both resumes still name the first.
- M5: each piped child keeps the last `ERROR_TAIL` = 2048 characters of standard error, from a whole word on once cut (`Child.errors()`, `spawn.ts`); a terminal's is empty.
  `failureText(raw, token)` (`local-agent.ts`) cleans it with `plain` and `oneLine`, replaces the exact token and every `lodge…_` token-shaped value with `[token]`, and names an empty standard error.
  `AgentSession.reason()` gives it for a failed turn, in both agents (Claude Code: on a non-zero exit, not after `stop`); `null` for a clean end or a stop.
  The token test is cheap and is in: a session token, a token-shaped value, and a machine token in standard error all come out as `[token]` (`agents.test.ts`, `agent-codex-ends.test.ts`, `agent-claude.test.ts`).
  The cut drops a partial first word, so a token split by the 2048-character boundary does not survive as a fragment.
  The review's own fix said "never its text"; the coordinator's item asked for the cleaned tail, which is what is built; nothing reads `reason()` yet, D's log or the server would.
- M4, for the merge: keep X's `SANDBOXES` in `codexArgs`, an allow-list that is also the argument table, and have D ask it (a `codexModes` export or `codexArgs` itself) instead of its `WITHHELD` entry for `codex`.

Failing-first lines, before the source changes:

- `SyntaxError: Export named 'failureText' not found in module '…/src/runner/index.ts'` (`agents.test.ts`), and the same for `ERROR_TAIL` (`spawn.test.ts`).
- `TypeError: session.reason is not a function` (five Codex cases, two Claude Code cases).
- `an_unfinished_turn_exiting_cleanly_ends_the_session_with_null` and the no-thread case: `expect(received).toBeNull()`.
- `an_error_reading_a_turn_stops_it_before_the_session_ends`: `expect(received).toBe(expected)` on `stopped`, never set.
- M3's test passes on the fixed code by design; with the `thread === null` guard removed it fails (`a_later_thread_id_does_not_redirect_the_session`), and so does each of the M1, M2, and no-thread mutations, each caught by its own test alone.

Gate, once under the lock (`systemd-run --scope -p MemoryMax=2G`, `nice -n 19`, `flock heavy.lock`, `sh scripts/check-ts.sh`): exit 0 in 40 s; Biome, `tsc`, depcruise, knip, and `bun test` 3174 pass, 0 fail, 277 files, `bun test` 29.88 s; log kept outside the repository.
Slowest of the touched test files, alone: `spawn.test.ts` 0.63 s (real processes, L's), `agent-codex.test.ts` 0.14 s (the Done case's two real processes), `agent-claude.test.ts` 0.12 s.

Commit `233998b` on `server-runner-x`, pushed.

### Also seen (fix round)

- `ts/src/runner/agent-codex.ts`: a turn ended by `LINE_LIMIT` reports "the agent wrote nothing to standard error", since `Output` logs the overflow but the agent cannot see it; a named reason would need `Child` to expose it (K4 item 16 decides whether it matters).
- `ts/src/runner/agent-codex.ts`: a `turn.failed` event carries Codex's own `error.message`; the reason uses standard error only, so if K4 shows Codex puts the cause there rather than on standard error, `codexEvent` should keep it, cleaned by `failureText`.
- `ts/src/runner/spawn.ts`: standard error is now read for every pipe child, so a child writing a lot to it no longer goes to `/dev/null` but through a 2048-character window; memory stays bounded, and a child can no longer block on a full standard-error pipe because the reader drains it.
- `ts/src/runner/local-agent.ts`: `TOKEN_SHAPED` also hides harmless text such as a folder named `lodge_runner_config`; over-hiding was preferred to a word boundary that `xlodge_…` would slip past.
