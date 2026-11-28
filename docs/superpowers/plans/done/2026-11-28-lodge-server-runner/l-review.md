Counts: Blocker 0, Important 3, Minor 5

# Review of slice L (server-runner-l at d9daa77 against 86227aa)

Reviewer: Opus 5.5, one agent, no subagents; security angle first, then correctness, the builder's calls, tests, and test time.
Probes ran in a detached scratch worktree of d9daa77 (removed at the end), each under `timeout` and `systemd-run --user --scope -p MemoryMax=2G`; no real `claude` or `codex`, no network.

## Findings

### I-1 · Important · a session whose agent exits by itself leaves its group running

`ts/src/runner/spawn.ts:61-64` and `:79-80`.
`stop()` returns at once when the leader has exited (`if (done) return;`), and nothing else signals the group on a natural exit.
Case: the agent starts an MCP server, a backgrounded Bash command, or any helper in its group, then exits by itself (end of input, a crash, an error result); the daemon's later `stop()` is a no-op.
Probe: a pipe child that spawns `sleep 30` in its group and exits; after `child.exited` resolved and `await child.stop()`, the grandchild was still alive 200 ms later (`grandchild alive after stop(): true`).
So the builder's "no group member outlives a stop" holds only for a stop sent while the leader lives; the helpers keep running unattended with her environment and the session's `LODGE_TOKEN` (revoked at the end, but the processes are not), against calls 12 and 21 ("an agent spawned before the drop never runs on unattended").
The terminal path has the same gap (probed: a grandchild holding the pseudo-terminal outlived the close); for `claude --cloud`, whose start process exits by design, any local helper it leaves would run on.
`spawn.test.ts:127-135` (`stop_after_exit_does_nothing`) pins the early return.
Fix: on `proc.exited`, signal the group at once (SIGTERM, then SIGKILL on the injected timer, or SIGKILL straight away), which is safe because Linux keeps a PGID reserved while any member lives; `stop()` after exit then only awaits that.
Test: the fake with `grandchild: true` ending its input by itself, the grandchild gone without a `stop()` (and `stop_after_exit_does_nothing` rewritten to "stop after exit sends no SIGTERM to a dead leader and leaves no member").

### I-2 · Important · `absoluteRule` passes white space, commas, and braces, whose parsing in the rule is unverified

`ts/src/runner/agent-claude.ts:81` (`PLAIN_ABSOLUTE`).
Probe: `/home/u/My Config/lodge` gives `//home/u/My Config/lodge`; `/home/u/a,b`, `/home/u/{a,b}`, `/srv/ x `, and a U+2028 inside a name all pass.
`--disallowedTools` is documented as a comma- or space-separated list; whether Claude Code splits inside the parentheses, and whether its path matcher expands braces, is not verified (K3 does not list it).
If a space or comma splits the rule, `Edit(//home/u/My` and `Config/lodge/**)` are two malformed rules, the config-folder deny is silently lost, and an `acceptEdits` session can `Edit` `runner.json` to put `--dangerously-skip-permissions` into the next start's executable: the exact widening call 15 denies.
A brace in the folder name makes the rule match `a` or `b`, not the literal folder.
Fix: fail closed: refuse white space (`\s`, and the Unicode separators), `,`, `{`, `}` with the same sentence until K3 shows they parse; add K3 item "a config folder with a space and a comma, then try `Edit` on its file"; add the cases to the `absolute_rule_refuses…` table (`ts/tests/runner/agents.test.ts:212`).
The refusal sentence could name which folder (the runner's config folder or the Claude Code folder) without echoing the path, so she knows which to move.

### I-3 · Important · for the author: the denies protect paths under the folder only; the same widening paths elsewhere stand open unless `acceptEdits` refuses edits outside the folder

`ts/src/runner/agent-claude.ts:74-101`, from plan call 15's list.
The relative rules (`.git/**`, `.lodge.toml`, `.claude/**`) cover the mapped folder only, and the absolute ones cover the runner's config and `claudeFolder` only.
Not covered, each letting one session widen every later one, interactive ones included:
- `~/.claude.json`, which holds user-scope MCP servers (a command run at every session start) and per-project allowed tools;
- the global git config (`~/.gitconfig`, `$XDG_CONFIG_HOME/git/config`): `core.fsmonitor` and `core.hooksPath`, the very reason `.git/**` is denied;
- a mapped folder that is a subfolder of its repository: the root's `.git` and `.lodge.toml` lie outside the folder, and the root's `.lodge.toml` is where the hook takes its server from (`ts/src/cli/hook-send.ts:39-47`), so the session token would go to whatever server it names;
- a worktree's common git directory, which holds the `config` of every worktree;
- the folder Claude Code really reads when the runner's environment sets `CLAUDE_CONFIG_DIR`, which `sessionEnv` passes through (`ts/src/runner/local-agent.ts:201-202`) while the caller denies `claudeFolder`.
All of these are safe only if `acceptEdits` refuses an `Edit` outside the working folder in print mode, which K3 lists as open; `~/.claude/**` is denied on the same footing, so the list is inconsistent either way.
Fix (her call on the list): add `~/.claude.json` and the git config files as absolute `Edit` and `Write` denies (`deniedTools` taking the home folder or an extra list), derive `claudeFolder` from the env the child gets (`CLAUDE_CONFIG_DIR`, else `$HOME/.claude`), deny the repository root's `.git` and `.lodge.toml` absolutely when D finds the folder is not the root, and make K3 settle the out-of-folder question first.
Cost if left: if K3 finds `acceptEdits` approves out-of-folder edits, an `acceptEdits` session can make every later session (and her shell's `git status`) run a command of its choosing.

### M-1 · Minor · `splitLines` is quadratic in a line's length and has no cap

`ts/src/runner/lines.ts:8-11`: each chunk re-concatenates and re-splits the whole pending line.
Measured on one line fed in 64 KiB chunks: 4 MiB 199 ms, 16 MiB 3165 ms, 64 MiB 52753 ms, all on the runner's one event loop.
At about 128 MiB the loop would block past the hub's 90-second drop (call 22), ending every session on the machine; memory is about three times the line.
Real `claude` lines are bounded by tool-result truncation to a few MiB, hence Minor.
Fix: look for `\n` in the new chunk only, keep pending parts in an array, and drop (and log by length only) a line over a cap such as 8 MiB, above the 1 MiB brief and the 256 KiB reply.

### M-2 · Minor · the `Bun.write(Bun.stdout)` note is too broad for wave 3

Report, "Also seen", and `ts/tests/fixtures/fake-claude.ts:54-58`.
Bounded proof (Bun 1.3.14, each under `timeout 5`): `await Bun.write(Bun.stdout, text)` alone wrote 65536, 65537, and 307200 bytes to a pipe and finished, also while reading standard input and after a timer hop; with `process.stdout.isTTY` read first, 65536 bytes finished and 65537 or 307200 stalled at exactly 65536 bytes until `timeout` (rc 124); the builder's own fake with `Bun.write` reproduced the stall (65536, rc 124) on a pipe and wrote all 614521 bytes to a file.
So the stall needs both `process.stdout` touched and a write over 64 KiB to a pipe; the fake touches it for `isTTY` (`fake-claude.ts:41`).
Fix: the note for X and C1 should read "never mix `process.stdout` and `Bun.stdout` in one fake; `process.stdout.write` with a callback is safe".

### M-3 · Minor · test time: one file over the budget, real sleeps, polling, and spawns a function call would replace

Measured alone: `agent-claude.test.ts` 1.32 s (over the about 1 s budget, not named in the report), `spawn.test.ts` 0.92 s, the other three about 0.1 s each.
Per test (JUnit times): `two_messages_during_one_turn_are_answered_in_order` 0.66 s, of which 0.6 s is the fake's real `delayMs: 200` per turn (`agent-claude.test.ts:105`, `fake-claude.ts:92`); `a_reply_split_across_two_chunks_arrives_whole` 0.12 s, a real 50 ms sleep (`fake-claude.ts:107`); `stop_kills_the_group_after_ten_seconds_on_the_timer` 0.12 s, with a polling loop and a fixed `Bun.sleep(50)` (`spawn.test.ts:116`, `:119`); every other spawning test about 50 to 65 ms, the cost of one `bun` start.
`gone()` (`agent-world.ts:180-183`) is a polling loop with real sleeps.
Cheaper forms:
- `conversation` (`agent-claude.ts:102-141`) against an in-memory `Child` (a `Queue`-backed fake the test pushes lines into): say ordering and `busy`, the prompt as the first line, a split reply, replies ending at exit, a message after exit; all function calls, no sleeps;
- the argument list and the environment through a recording `Spawner`; one real spawn kept for the plan's "Done" test, which can also assert the recorded argv, the token's presence, and its absence from the log;
- `child()` taking an injected `kill` (it already takes a `Process`), so the 10-second escalation is a function test and one real spawn proves only that the group dies.
That leaves about five spawns across both files instead of eighteen.
The report also lacks the gate's `bun test` wall time and the three slowest files the wave-2 brief asks for.

### M-4 · Minor · the 10-second kill can throw inside a timer callback

`ts/src/runner/spawn.ts:40-46`, `:82-85`.
`signal` rethrows anything but `ESRCH`; inside the `timers.after` callback that is an uncaught exception in the runner process.
`EPERM` is possible when every remaining member of the group changed credentials (a setuid program the session ran).
Fix: in the timer path, log the error's code and carry on.

### M-5 · Minor · a missing folder is reported as a missing executable

Probe: `pipe([process.execPath, "-e", "1"], "/nonexistent-folder", …)` threw `ENOENT: no such file or directory, posix_spawn '<bun path>'`.
D's log will blame the executable when a mapped folder was moved; D (or `pipe`) should check the folder first and say so.
The error carries neither the token nor the arguments (checked).

## The builder's calls

- Two files beyond the plan's list (`local-agent.ts`, `queue.ts`): sound; the cycle is real, and one `Queue` behind both readers is one implementation.
- Refusal as a thrown `Refused(reason)`: sound; D must also catch a plain `Error` from `Bun.spawn` (M-5), for which `REFUSALS` (`ts/src/core/runner-messages.ts:10-22`) has no reason; D or P should add one or map it.
- `LocalAgent` not yet exported from `#runner`: sound.
- `sessionEnv` dropping every `LODGE_` variable: sound and matches call 16's "any of the runner's own removed"; the hook takes its server from `LODGE_SERVER` first (`hook-send.ts:42`), so keeping it would send the session token elsewhere. Incomplete for `CLAUDE_CONFIG_DIR` (I-3).
- `absoluteRule` refusing non-plain paths and dropping trailing slashes: the right direction, incomplete (I-2).
- Standard error of a pipe child ignored: sound for secrecy; K3 failures will be harder to read; a byte count later is cheap.
- SIGKILL to the group once the leader has exited: sound and safe (the SIGKILL follows the reap by microseconds, a PGID stays reserved while a member lives, and `pid_max` here is 4194304); incomplete, since it runs only inside a `stop()` begun before the exit (I-1).
- A `result` without a string `result` as an empty reply: sound.
- `userMessage` form: the plan's, K3's to confirm.
- The lodge lines and `lodgeLine` throwing on a malformed ID: sound; IDs are checked by `isWorkItemId`, so neither line can carry a newline or a leading `-`.
- Terminal `write` ignored and logged: sound (call 23).
- `trackChildren` spying on `Bun.spawn`: test-only (`ts/tests/fixtures/`, imported by tests alone), calls through, restored in `afterEach`; killing `-pid` of an exited child could in principle hit a reused group, negligible at this `pid_max`; safe.
- Commit trailer `Co-Authored-By: Claude`: the repository's rule over the wave brief's `Claude Opus 5.5`; harmless, the author's to settle once for all slices.

## For the author

- I-3: whether the deny list grows to `~/.claude.json`, the git config, a repository root above the folder, and `CLAUDE_CONFIG_DIR`, or whether K3's answer on out-of-folder edits in `acceptEdits` is the boundary and `~/.claude/**` stays as belt and braces.
- I-1 for cloud starts: whether a `claude --cloud` start process's local leftovers are killed at its exit (the review assumes yes; C1 builds it).
- Whether `claude-code`'s `executable` from config may carry flags: `LocalStart.executable` is spread before `-p` (`agent-claude.ts:145`), so a config holding `["claude", "--dangerously-skip-permissions"]` passes every deny; a one-line refusal of an element starting with `-` in `claudeCode` (or R's config check) would fail closed against a careless hand edit or a session that manages to write the config by Bash.

## Also seen

- `--disallowedTools` last: pinned by `agent-claude.test.ts:57-82` (`toEqual` on the whole list), so a reordering fails there; if a positional were appended later, commander's variadic option would take it as one more rule (fail closed, the text lost); an option appended ends the list. No change needed.
- No server- or config-supplied value becomes an option or a second argument: mode is checked by `modeRank` (`indexOf`, so no prototype key passes; `ts/src/core/runner-modes.ts:8-10`), the session ID and token go to the environment only, the folder is the `cwd`, the brief and messages go to standard input as JSON, and each deny rule starts with `Edit(`, `Write(`, or `Read(`.
- Reply text is passed raw (`agent-claude.ts:119`): control characters and escape sequences reach D and T; T must run it through the one text cleaner before a thread message.
- Turn tracking assumes exactly one `result` per user message; if real `claude` omits one (a blocked `UserPromptSubmit` hook, say), every later `say` queues forever; worth a K3 check, and D may want a turn timeout.
- `plain` leaves other escapes (`ESC ( B`, `ESC 7`, the 8-bit CSI `0x9b`) and a bare `\r` inside a line; C1's anchored `CLOUD_ID` then fails closed, which is right, but nothing from `plain` should be printed or posted as clean.
- `sessionEnv` also passes `NOTIFY_SOCKET` and `INVOCATION_ID` (under systemd), `CLAUDECODE` and `CLAUDE_CODE_*` (when the runner was started inside a Claude Code session), and `GIT_DIR` or other `GIT_` variables, which would point the session's git elsewhere; dropping `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`, and `CLAUDECODE` is cheap.
- Probed and fine: a 1 MiB write to a child that never reads and then exits gives no unhandled rejection and the runner runs on; `streamEvent` on JSON nested 10^6 deep answers `other` without throwing; the terminal is closed by its exit callback even when a grandchild holds the pseudo-terminal open; a spawn failure's error carries neither token nor arguments.
- The log callback receives fixed strings only (`spawn.ts`), and `src/runner/` has no `console` or `process.env` read; depcruise confines spawning to `runner/spawn.ts` (`.dependency-cruiser.cjs:78`).
- `FakeTimers` (`ts/tests/runner/fake-timers.ts`) is the only fake of the `Timers` port in the tree, so no duplicate.
- `Queue.read()` assumes one reader; a second `replies()` call would split replies between two readers; the type does not say so.
