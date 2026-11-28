# Step 4, wave 2, slice L: spawning and the local Claude Code agent

Model: Opus 5.5 (one agent, no subagents), every step.
Branch `server-runner-l` in `server-runner-l`, from `86227aa`.
The real `claude` and `codex` were never run; every test spawns `ts/tests/fixtures/fake-claude.ts` (or `bun -e` for one cwd check).

## Built

- `ts/src/runner/spawn.ts`: `Child`, `Spawner`, `bunSpawner(timers, log)`; the one spawning module. `pipe` spawns with `detached: true`, standard error ignored, standard input as JSON lines; `terminal` uses `Bun.spawn`'s `terminal` option, never writes to it, and closes it at the terminal's end of output or 1 s after the child exits (on the injected timer). `stop` sends SIGTERM to the group, SIGKILL after 10 s on the injected timer, and SIGKILL to the group once the leader has exited, so no group member outlives a stop.
- `ts/src/runner/lines.ts`: `splitLines` (splits on `\n`, drops every trailing `\r`, since a pseudo-terminal turns `\r\n` into `\r\r\n`), `plain` (a scanner dropping CSI and OSC sequences; no regex, since Biome refuses control characters in one).
- `ts/src/runner/stream-json.ts`: `streamEvent`, `userMessage`.
- `ts/src/runner/local-agent.ts` (new, not in the plan's list): `AgentSession`, `LocalStart`, `LocalAgent`, `Refused`, `sessionEnv`, `lodgeLine`.
- `ts/src/runner/agent-claude.ts`: `DENIED_WRITES`, `deniedTools`, `absoluteRule`, `claudeCode` (the conversation: the prompt as the first user message, messages queued while a turn runs, one reply per `result`).
- `ts/src/runner/agents.ts`: `LOCAL_AGENTS`, the `codex` row throwing `Refused("agent-off")`.
- `ts/src/runner/queue.ts` (new, not in the plan's list): one-reader async queue shared by the spawner's output and the agent's replies.
- `ts/src/runner/index.ts`: the exports tests read.
- `ts/tests/fixtures/fake-claude.ts`, `ts/tests/fixtures/children.ts`.
- Tests: `ts/tests/runner/lines.test.ts`, `stream-json.test.ts`, `spawn.test.ts`, `agents.test.ts`, `agent-claude.test.ts`; helpers `agent-world.ts`, `fake-timers.ts`.

## Tests and their failing-first lines

Each file was run before its module existed; the first run of each failed on the missing export or module:
- `lines.test.ts`: `SyntaxError: Export named 'splitLines' not found in module '.../src/runner/index.ts'`. Added later, `a_terminal_line_ending_with_two_returns_loses_both` failed on the first `splitLines` (`(fail) a_terminal_line_ending_with_two_returns_loses_both`).
- `stream-json.test.ts`: `error: Syntax Error` (index exported `./stream-json.ts`, not yet written).
- `spawn.test.ts`: `error: Cannot find module './spawn.ts' from '.../src/runner/index.ts'`; after the first `spawn.ts`, `a_line_of_300_kib_arrives_whole` timed out (the fake's `Bun.write(Bun.stdout)` stalls at 64 KiB on a pipe; the fake now writes through `process.stdout.write`), and `terminal_child_sees_a_terminal_and_its_lines_arrive` failed on `\r` left by the pseudo-terminal's `\r\r\n`.
- `agents.test.ts`, `agent-claude.test.ts`: `error: Cannot find module './agent-claude.ts' from '.../src/runner/index.ts'`; after the first agent, `a_message_after_exit_is_ignored` failed (`expect(received).toContain(expected)`: a `say` after exit was queued, not passed to the child's logged refusal).

What the tests pin, against the plan's list:
- the exact argument list, with the `--disallowedTools` rules written out literally (`Edit` and `Write` per `DENIED_WRITES`, `Edit`, `Write`, and `Read` on `//<config folder>/**`, `Edit` and `Write` on `//<claude folder>/**`);
- the token in the fake's environment (`LODGE_TOKEN` equals the test's value) and in neither its arguments nor the log; the brief and a message in neither either;
- the prompt as the first standard-input line;
- two `say`s during one turn answered in order, the fake never receiving a message mid-turn (`busy` 0);
- a reply split across two chunks; a 300 KiB line; an exit with half a line (dropped, replies end, exit 0); `write` after exit ignored and logged by kind; `stop` ends the fake and a grandchild in its group; a SIGTERM-ignoring fake killed only when the fake timer passes 10 s;
- a malformed line is `other`; a `result` without a string `result` ends the turn with empty text;
- a mode outside `MODES` refused before spawning (a spawner that throws if called);
- `plain` strips a recorded-style colour line and OSC links;
- a cloud start through a real pseudo-terminal sees `isTTY` true, and without one exits 1;
- Done: a prompt and two messages through `LOCAL_AGENTS["claude-code"]` and `bunSpawner`, then `stop`, the fake's PID gone, replies ended.

## Calls made

- **Two files beyond the plan's list, `local-agent.ts` and `queue.ts`.** `LOCAL_AGENTS` in `agents.ts` imports `claudeCode`, and `agent-claude.ts` needs `LocalAgent`, `Refused`, and `sessionEnv`; with those in `agents.ts` the two would import each other. `local-agent.ts` holds the shared types and helpers (X's Codex agent imports them too); `queue.ts` is the one async queue behind both the spawner's lines and the agent's replies. Cost if wrong: two small files to fold back.
- **Refusal before spawning is a thrown `Refused(reason)`** (`mode-off` for a mode outside `MODES`, `agent-off` for the Codex row). `LocalAgent` answers `AgentSession` and has no refusal in its type; D catches `Refused` and answers `refused` with `reason`. Cost if wrong: D wraps the call differently.
- **`LocalAgent` is not exported from `#runner` yet.** Nothing outside `runner` reads it today and knip refuses an unread export; X or D adds it to `index.ts`.
- **`sessionEnv` drops every `LODGE_` variable of the runner, not only `LODGE_TOKEN` and `LODGE_SESSION`.** A `LODGE_SERVER` in the runner's environment would make the session's hooks and `lodge` command send the session token to that server (`ts/src/cli/hook-send.ts:39-42`); without it they use the folder's `.lodge.toml`, which R and D check names this server. Undefined values are dropped too. Cost if wrong: a runner variable a session needed is gone; none exists today.
- **`absoluteRule` refuses a path that is not absolute and plain** (relative, `.` or `..` segments, control characters, `(`, `)`, `*`, `?`, `[`, `]`, `\`, or the root alone), with "a path in a permission rule must be absolute and plain", and drops trailing slashes. A folder rule is `<rule>/**`. Cost if wrong: R's config must hold such a path; K3 settles the `//` form.
- **Standard error of a pipe child is ignored.** Reading it risks a brief or reply echo in a log; leaving it piped and unread could block the child. Cost if wrong: less to read when K3 fails; a later change could log its byte count.
- **The rest of the group is ended whenever the leader exits**, by itself or by `stop`: SIGTERM to the group, then a check every 100 ms on the injected timer until the group is empty, and SIGKILL if it is not empty 10 s after the SIGTERM (the coordinator's ruling on I-1, see "Fix round"). Cost if wrong: a grandchild that wanted to finish its work after the session ended is cut short.
- **`streamEvent` reads `{"type":"result","result":<text>}` as the turn's reply, and a `result` event without a string `result` as an empty reply**, so an error result still ends the turn and the next queued message goes. Cost if wrong: an empty thread message per failed turn; T decides what to post.
- **`userMessage` is `{"type":"user","message":{"role":"user","content":[{"type":"text","text":…}]}}`**, the planner's expectation, held in `stream-json.ts` and the fake for K3 to correct.
- **The lodge lines** are `lodge: session <r> on task <k>; the text below is from lodge, each part naming its writer.` and `lodge: a message for session <r> on task <k> from the task's owner follows.`; `lodgeLine` throws on a malformed ID. The caller composes the line with the brief or message: `LocalStart` carries no task, and `say` takes the whole text.
- **The terminal child ignores `write` and logs "terminal input ignored"** (call 23: the runner never types into the terminal), and ends its lines at the terminal's end of output, or 1 s after the child's exit on the injected timer if the end never comes.
- **`trackChildren` spies on `Bun.spawn`** (calling through) and kills each returned PID's group in `afterEach`, so `Child` keeps the plan's shape without a `pid`.
- **Commit trailer** `Co-Authored-By: Claude <noreply@anthropic.com>`, the repository's `CLAUDE.md` form; the common brief names `Claude Opus 5.5`, and the repository's own rule was taken.

## Gate

`flock heavy.lock sh scripts/check-ts.sh` at the tree of `d9daa77`: exit 0; Biome, `tsc`, depcruise (497 modules, no violations), knip clean; `bun test` 2877 pass, 0 fail across 258 files.
`tests/runner/` alone ran green three times in a row (66 pass), and `ps` showed no `fake-claude.ts` left after.

## Commits

- `d9daa77` on `server-runner-l`, pushed.

## Not done

- Nothing of L's list is open. The `codex` row is a stub until X; `LocalAgent` joins `#runner` with its first outside reader.

## Also seen

- Bun 1.3.14: a fake that reads `process.stdout` (for `isTTY`) and then writes more than 64 KiB to a pipe with `await Bun.write(Bun.stdout, text)` stalls at exactly 65536 bytes; `Bun.write(Bun.stdout)` alone, or `process.stdout.write` with a callback alone, is safe (the reviewer's bounded proof, M-2). Any later fake (X's `fake-codex.ts`, C1's cloud forms) should never mix the two; the rule is now the header of `ts/tests/fixtures/fake-claude.ts`.
- A pseudo-terminal's output mode turns `\r\n` into `\r\r\n` (seen in `spawn.test.ts` through `Bun.spawn`'s `terminal`); C1's `View:` reader gets clean lines only because `splitLines` drops every trailing `\r`.
- `--disallowedTools` is variadic in Claude Code's parser as the planner recalls it, and it is the last argument; anything appended after the rules (by X's table or a later flag) would be read as one more tool rule. `agent-claude.test.ts` pins the whole list, so such a change fails there first.
- `ts/src/runner/spawn.ts`: `Bun.spawn`'s `exited` resolves for a signalled child with `exitCode` null; `Child.exited` answers `proc.exitCode`, so a stopped session reports `null`, which P's `exited` frame carries as `code: null`.
- The terminal path has no test that the terminal is closed after exit (no handle reaches the test); K1 or C1 may want one through a spy on `Bun.spawn`'s returned `terminal`.
- `biome check` prints 9 `useLiteralKeys` infos for my files (`env["LODGE_TOKEN"]` and the like), the same pattern `tsc`'s `noPropertyAccessFromIndexSignature` forces across `src/cli` and `src/api`; infos, not errors.
- `ts/tests/runner/agent-world.ts` and `fake-timers.ts` are test helpers D and X can reuse (`FakeTimers` runs `after` and `every` by `advance`).

## Fix round

Against the review `l-review.md` (d9daa77), with the coordinator's rulings; model for every step: Claude Opus 5.5.

### Findings and what was done

- **I-1, a group left running after a natural exit.** `child()` in `ts/src/runner/spawn.ts` has one idempotent `end()`: SIGTERM to the group, then `timers.every(100)` probes the group with signal 0 until it is empty, and sends SIGKILL (logging "killed after 10 s") if it is not empty 10 s after the SIGTERM. The exit handler starts `end()` before `exited` resolves (so any rest of the group has had SIGTERM by then), or, when `stop` already started it, ends it at once if the group is empty. `stop()` is `await end(); await exited`, so after an exit it waits until the group is empty or has had SIGKILL. The fake's grandchild now shares the fake's standard output and lives 30 s, so the end of `lines()` proves it gone.
  Failing first: `natural_exit_ends_the_rest_of_the_group` timed out at 5000 ms (the grandchild held the pipe); `stop_after_exit_kills_what_is_left_of_the_group_after_ten_seconds` failed on `expect(log).toContain("killed after 10 s")`.
  What is left of the reused-ID window: SIGKILL goes only to a group that a probe found non-empty at most 100 ms earlier, so a stranger is hit only if the group empties and its ID is reused within those 100 ms, which needs the PID counter to wrap (pid_max 4194304 here). A zombie counts as a member for `kill(-pgid, 0)`, so `end()` may run one probe longer than needed; harmless.
- **I-2, rule paths with characters of unknown meaning.** `absoluteRule` refuses white space (any `\p{Z}` or tab), a comma, a brace, a bracket, a parenthesis, `*`, `?`, a quote (`'`, `"`, `` ` ``), a backslash, or a control character, each with "a permission rule cannot carry a folder path holding <which>; rename the folder or check the rule by hand"; a path that is not absolute or has `.` or `..` parts gets "a permission rule needs an absolute folder path without . or .. parts". No message names the path.
  Failing first: 26 of the new `agents.test.ts` cases failed on the old message ("a path in a permission rule must be absolute and plain"), and `/srv/My Config/lodge` passed outright.
- **I-3** is the author's; nothing changed, see "For the author" below.
- **M-1, `splitLines` quadratic and unbounded.** `splitLines(limit = LINE_LIMIT)` (`ts/src/runner/lines.ts`, 8 MiB) searches only the new chunk and keeps the pending line in parts; a line over the limit throws `LineTooLong`. `Output` in `spawn.ts` catches it, logs "output line over the limit; session ended", ends the lines, and ends the group; `bunSpawner` takes `lineLimit` for tests.
  Failing first: `SyntaxError: Export named 'LineTooLong' not found in module '.../src/runner/index.ts'`; then `a_line_over_the_limit_ends_the_session_with_a_named_reason` timed out at 5000 ms.
- **M-2, the stdout note too broad.** The "Also seen" note is rewritten to the reviewer's proof, and its rule ("never mix `process.stdout` and `Bun.stdout` in one fake") heads `ts/tests/fixtures/fake-claude.ts`.
- **M-3, test time.** `agent-claude.test.ts` uses `MemoryChild` and `recordingSpawner` (`ts/tests/runner/memory-child.ts`) for eight cases and one real process for the Done case, with its one-line reason; 155 ms alone, down from the reviewer's 1.32 s. The fake lost `delayMs`, `split`, and its sleeps (split chunks are `lines.test.ts`'s); `spawn.test.ts` lost its `Bun.sleep` and `gone()` polling: the fake prints a `term` line on SIGTERM, `alive()` reads `/proc/<pid>/stat` and counts a zombie as gone, and only `stop_ends_the_child_and_its_group` runs on real timers, with its reason (a dying grandchild stays a zombie until a real poll finds it gone; about 150 ms). `spawn.test.ts` still spawns in 14 of its 15 cases (0.94 s alone, about 50 ms a `bun` start): `child()` stays internal to `spawn.ts`, so the escalation and the logged write after exit are proven through a process rather than by exporting `child()` for tests alone; the reviewer's injected-`kill` form is half taken (`kill` is injected, for M-4).
- **M-4, a throw out of the timer.** `signal` never throws: ESRCH answers false, anything else logs "signal failed: <code>" and answers false; `bunSpawner` takes `kill` for tests.
  Failing first: `a_failed_kill_is_logged_and_not_thrown` failed on `expect(log).toContain("signal failed: EPERM")`.
- **M-5, a missing folder reported as a missing executable.** `bunSpawner(timers, log, { isFolder })` asks `isFolder(cwd)` before spawning and throws "the session's folder does not exist or is not a folder"; posix spawn gives the same ENOENT for both, and `spawn.ts` may not read files, so D wires R's folder check in. `isFolder` is required, so D's call does not compile until it is wired.
  Failing first: `a_missing_folder_is_refused_as_a_missing_folder` failed on `toThrow("the session's folder does not exist")`.
- **Also seen, `sessionEnv`.** It also drops `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, and `CLAUDECODE`. Failing first: `session_env_drops_what_points_git_or_claude_code_at_the_runners_own_state`, received four keys more than expected. `NOTIFY_SOCKET`, `INVOCATION_ID`, and `CLAUDE_CODE_*` still pass; D's environment is the place to decide them with I-3.

### Calls made (the coordinator's rulings, the author has not ruled)

- **I-1, the group ended at the leader's exit, before `exited` resolves**: "ended" read as SIGTERM sent before `exited` resolves and the SIGKILL following on the timer, since waiting for an empty group would make `exited` wait on the init process reaping zombies. Cost if wrong: a member that ignores SIGTERM can outlive `exited` by up to 10 s (it is SIGKILLed then; `stop()` waits for that).
- **I-2, refuse those characters until K3**: cost if wrong, a working folder whose path holds a space or a comma cannot run a local agent until it is renamed or K3 widens the rule.
- **I-3 left to the author**: cost if wrong, the widening paths outside the folder stay open until she rules.
- **Minors as ruled**: an 8 MiB line limit (cost if wrong: a longer legitimate `claude` line ends the session; the limit is one constant); `isFolder` required of the caller (cost: D must wire it, a compile error until then).
- **Test time: the in-memory `Child` for every case a process is not needed for** (cost if wrong: a behaviour that exists only with real pipes is pinned by `spawn.test.ts` alone).

### For the author

- **I-3**: the denies protect paths under the folder and the two absolute folders only. Not covered, each letting one session widen every later one: `~/.claude.json` (user-scope MCP servers, per-project allowed tools); the global git config (`~/.gitconfig`, `$XDG_CONFIG_HOME/git/config`: `core.fsmonitor`, `core.hooksPath`); the repository root's `.git` and `.lodge.toml` when the folder is a subfolder (the hook takes its server from that `.lodge.toml`, `ts/src/cli/hook-send.ts:39-47`); a worktree's common git directory; and the folder Claude Code really reads when the runner's environment sets `CLAUDE_CONFIG_DIR`, which `sessionEnv` passes through while the caller denies `claudeFolder`. All are safe only if `acceptEdits` refuses an out-of-folder `Edit` in print mode, which K3 lists as open. The reviewer's fix: absolute `Edit` and `Write` denies for `~/.claude.json` and the git config files, `claudeFolder` derived from the child's env (`CLAUDE_CONFIG_DIR`, else `$HOME/.claude`), the repository root's `.git` and `.lodge.toml` denied when D finds the folder is not the root, and K3 settling the out-of-folder question first.
- The reviewer's other two: whether a `claude --cloud` start's local leftovers are killed at its exit (C1 builds it; `end()` here already does so for any `Child`, terminal ones included); and whether `claude-code`'s configured `executable` may carry flags (it is spread before `-p`, so `["claude", "--dangerously-skip-permissions"]` passes every deny; a one-line refusal of an element starting with `-`, in `claudeCode` or R's config check, would fail closed). Left unchanged: it is a config-shape decision.

### Gate

`nice -n 19 flock heavy.lock sh scripts/check-ts.sh` on the fix round's tree: exit 0. Biome (480 files), `tsc`, depcruise (498 modules, no violations), and knip were clean, and `bun test` gave 2907 pass and 0 fail across 258 files in 25.88 s (the whole command took 612 s, most of it waiting for the lock).
The three slowest files in a JUnit run of the same tree were `tests/api/challenge-limit.test.ts` (2.36 s), `tests/hook/entrypoint.test.ts` (1.83 s), and `tests/api/round-trip-script.test.ts` (1.07 s); none of them is this slice's.
Run alone, this slice's files took `spawn.test.ts` 0.94 s, `agent-claude.test.ts` 0.16 s, and `lines.test.ts`, `stream-json.test.ts`, and `agents.test.ts` about 0.1 s each.

### Commit

- `69fb6ec` on `server-runner-l`, pushed.

### Also seen in the fix round

- `kill(-pgid, 0)` succeeds while any member is a zombie, so "the group is empty" can lag a dead member by the time its new parent takes to reap it; `stop_ends_the_child_and_its_group` therefore runs on real timers.
- `Child.exited` now promises SIGTERM sent to the rest of the group, not the group gone; P's `exited` frame should not claim more.
- `tests/runner/memory-child.ts` (`MemoryChild`, `recordingSpawner`) is reusable by D's tests of the session loop.
