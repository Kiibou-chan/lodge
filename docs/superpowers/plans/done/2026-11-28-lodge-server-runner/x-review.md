Counts: Blocker 0, Important 1, Minor 5

# Step 4, slice X review: the Codex agent

Reviewer model: Claude Opus 5.5, one agent, no subagents.
Branch `server-runner-x` at `92b1609`, diff `a81692f..92b1609`, read in the slice's worktree; probes ran in a scratch detached worktree at `92b1609` (`.claude/worktrees/review-x-probe` in the lodge repository, removed at the end) with a scratch test file, never on the branch.
The real `codex` was not run.
Checked by running: the slice's test files alone (`agent-codex.test.ts` 15 tests 0.16 s, `codex-args.test.ts` 19 tests 0.10 s, `agent-claude.test.ts` 0.14 s, `stream-json.test.ts` 0.08 s, all pass); seven scratch probes on `MemoryChild`; one mutation; Bun's `JSON.parse` on deep nesting and on a `__proto__` key.

## Findings

### I1 (Important) · The real-binary list does not check that the sandbox holds on a resume turn, nor against the folder's own Codex config

Handle: `ts/src/runner/agent-codex.ts:18` (the resume list), the builder's report, "For the coordinator's real-binary check", items 1, 4, and 8.
Case: every turn after the first is `codex exec resume <thread> --json --sandbox read-only -`.
Item 1 asks only whether `resume` *parses* `--sandbox` after the ID, item 4 only whether the thread continues, and item 8 checks that `--sandbox` wins over `sandbox_mode` only on a first turn and only for the user's `CODEX_HOME/config.toml`.
Nothing on the list shows that a resume turn actually runs commands under `read-only` (a resume that restores a stored policy, or accepts and ignores the flag, would pass items 1 and 4).
Nothing checks the folder's own `.codex/config.toml`: if `codex exec` loads a project's config (my recollection is that newer Codex versions do for a trusted project; unverified), its `sandbox_mode`, `notify` (a program run after each turn, outside the sandbox), `mcp_servers` (programs started outside the sandbox), and `shell_environment_policy` reach every unattended Codex start in that folder; this is the Codex twin of K3's question whether print mode starts a project's MCP servers without asking.
What happens if unchecked: the slice's whole security claim for turns 2 and later (and for a folder that carries `.codex/`) rests on a flag nobody has seen take effect.
Fix: add to K4 (no code change in X):
- a resume turn that asks to `touch probe` in the folder, with the same `CODEX_HOME` config as item 8, expecting the write refused;
- a scratch folder holding `.codex/config.toml` with `sandbox_mode = "danger-full-access"`, `notify = ["touch", "<scratch>/notified"]`, and an `mcp_servers` entry whose command touches a file: first turn and resume turn, expecting no write in the folder, no `notified`, and no MCP marker; repeat with the folder marked trusted in the scratch `CODEX_HOME`;
- with `approval_policy = "untrusted"` in the scratch config, a turn that runs a command neither hangs nor waits on standard input.
If any of these fails, `read-only` is not a boundary for later turns or for such folders, and X needs a fix round (for example `-c` overrides fixed in the table, or Codex refused for folders with `.codex/`).

### M1 (Minor) · A turn with no `turn.completed` that exits 0 ends the session with exit code 0

Handle: `ts/src/runner/agent-codex.ts:90`; pinned by `ts/tests/runner/agent-codex.test.ts:150` for the no-thread case.
Case (probe, `MemoryChild`): `thread.started`, one `agent_message`, no `turn.completed`, exit 0; `session.exited` resolves `0`.
What happens: D logs `end r-… task k-… exit 0` (`server-runner-d` `ts/src/runner/log.ts:18`) and sends `exited` with code 0; H2 passes the code to `events().exited` (`server-runner-h2` `ts/src/api/runner-hub.ts:132`).
Today nothing on the server reads the code, so it is not yet a correctness bug in the server's view; it becomes one the moment O or the page shows the code, because a Codex session never ends by itself in normal use (between turns no process runs), so every non-stop end of a Codex session is abnormal, and 0 is the one value that says otherwise.
Fix, smallest: in the abnormal branch, `return end(code === 0 ? null : code);` and change the expectation at `agent-codex.test.ts:158` to `null`, plus one case for an incomplete turn exiting 0.
D's word for null, `signal` (`log.ts:18`), then also covers "the agent stopped with no usable result" and a malformed thread; D's slice could change it to `no exit code`.
The cleaner fix, an end reason in `exited`, is a protocol change for later.

### M2 (Minor) · The error path ends the session without stopping the running turn

Handle: `ts/src/runner/agent-codex.ts:100` and `:105` (`.catch(() => end(null))`).
Case (probe): a `Child` whose `lines()` throws; `session.exited` resolves `null` and the child's `stopped` stays `false`.
What happens: D removes the session and sends `exited`, the server revokes the token, but the turn's process group runs on with no one holding it, and a later `stop()` from D is unlikely since the session is gone.
Reachability with `bunSpawner` is low: Bun's `JSON.parse` did not throw on 1,000,000 levels of nesting (probe), and `Child.exited` never rejects; so this is a latent leak, not a live one.
Fix: `.catch(() => { void current.stop(); end(null); })`, or have `end` stop `child` when it is set; one `MemoryChild` case whose `lines()` throws.

### M3 (Minor) · The call "the thread is fixed by the first turn" is pinned by no test

Handle: `ts/src/runner/agent-codex.ts:79`.
Case: mutation `event.kind === "thread" && thread === null` → `event.kind === "thread"`: all 34 tests of `agent-codex.test.ts` and `codex-args.test.ts` still pass; with the mutation, a later turn's `thread.started` with another valid ID redirects every following `resume` (probe shows the resume IDs change).
The security side holds without the guard (any later ID is still checked against `CODEX_THREAD`), so this is about the conversation, not the sandbox.
Fix: one case: turn 1 starts thread A and then prints a second `thread.started` B; turn 2 prints `thread.started` B; the third spawn's argument list still names A.

### M4 (Minor) · Two gates hold Codex at `read-only`

Handle: `ts/src/runner/agent-codex.ts:9-15` (`SANDBOXES`, an allow-list) and, on `server-runner-d`, `ts/src/runner/start.ts:62-75` (`WITHHELD`, a deny-list).
Case: K4 shows `workspace-write` can keep the deny paths; both places must change, and a merge that changes only one keeps refusing (both fail closed).
Not a hole, but one job in two places, against the one-implementation rule; the builder named it.
Fix, at the wave-3 merge: one source of truth; the natural one is X's table, since it is the argument table of call 14, and D asks `codexArgs` (or a `codexModes` it exports) whether a mode can run, instead of keeping its own list for `codex`.

### M5 (Minor) · A turn that Codex refuses leaves no trace of why

Handle: `ts/src/runner/spawn.ts:176` (`stderr: "ignore"`), reached by every Codex turn.
Case: a mapped folder that is not a git repository; my recollection (unverified) is that `codex exec` refuses there unless given `--skip-git-repo-check`, printing the reason on standard error only.
What happens: the first turn exits non-zero with nothing on standard output; the session ends with that code and D's log says `exit 1`, nothing else; the same holds for an argument the real parser refuses (K4 item 1).
Fix: none in X now; add to K4 a run in a non-git scratch folder; if Codex refuses there, the runner's start check (D) refuses Codex starts in such a folder with a reason, or the runner keeps the first line of standard error's length and a fixed classification, never its text.

## The argument list (dispatch's question)

- Message text: on standard input only (`agent-codex.ts:65-66`, `run` writes `text` and ends input); the argument list comes from `codexArgs` alone, which takes no text.
  Pinned by `the_prompt_is_the_whole_standard_input_of_the_first_turn` and the Done case's recorded argument lists.
- Mode: never enters the list; `SANDBOXES.get(mode)` maps to a fixed array, so `__proto__`, `toString`, `"read-only "` and every other string miss (tested).
- Thread ID: anchored UUID pattern, lower case, no `m` flag, so a trailing newline does not match (tested); a thread is set only after the check (`:79-84`), and the check is repeated in `codexArgs` for every resume.
  A thread cannot start with `-` and cannot be two arguments.
- Config: the executable is the only config value in the list; `parseConfig` refuses any element after the first that starts with `-` (`config.ts:72-73`); the folder is `cwd`, the token is the environment.
- Forged events inside agent text: an `agent_message` whose text holds `\n{"type":"turn.completed"}\n{"type":"thread.started",…}` arrives as one JSON-escaped line and is relayed as text (probe); nothing in it acts as an event.
- A `__proto__` key in an event is an own property after `JSON.parse` in Bun (probe), so `event["type"]` cannot be inherited.

## One implementation (dispatch's question)

- The Codex agent uses L's `Spawner.pipe`, `Queue`, `sessionEnv`, `Refused`, and the line reader through `Child.lines()`; no copy of any.
- `jsonObject` is the one reader of a JSON line for both agents; `streamEvent` now calls it.
  The predicate is unchanged: the old inline check (`typeof object`, not null, not an array) is exactly `isObject`, and a non-`SyntaxError` is still rethrown; `stream-json.test.ts` and `agent-claude.test.ts` pass.
- `codexEvent` is a second event parser beside `streamEvent`, but for a different format; that is not a second implementation of one job.
- Gate duplication: M4.

## A hostile or broken child (dispatch's question)

- Forged events in agent text: inert (above).
- A `thread.started` with another thread's ID mid-session: ignored, by `thread === null` (`:79`); probe confirms the resume keeps the first ID; untested (M3).
  In the first turn the first `thread.started` wins; a malformed first one stops the turn and ends the session with `null`, its reply dropped (tested).
- Huge lines: `Output` ends the child above `LINE_LIMIT` (8 Mi characters, `lines.ts:8`), logs a fixed line, and the turn ends incomplete, so the session ends with the turn's code (`null` after SIGTERM).
  A real Codex turn whose `command_execution` item carries a large `aggregated_output` could reach that limit on one line and end the session; added to K4 below.
- No newline: a last line without newline is dropped (`spawn.ts:15`), so a final `turn.completed` without newline makes the turn incomplete; with exit 0 that is M1.
- Output after exit: lines are read until standard output closes; when the main process exits, the rest of its group has SIGTERM and SIGKILL after 10 s, so the reader ends; a grandchild that left the group and holds standard output keeps `follow` pending, but `stop()` still ends the session (same for Claude Code).
- Several `turn.completed` in one turn: one reply (probe: three completions, one `""`), by `!completed` (`:76`); untested, harmless.
- An error inside `follow`: M2.

## Test time and the fake

- No real waiting: `settled()` is twenty microtask turns; the Done case uses `FakeTimers`.
- One spawning case, the Done case, with its one-line reason; two real processes; the file runs in 0.16 s alone.
- `fake-codex.ts` writes only through `process.stdout.write` with a callback, reads input through `Bun.stdin.stream()` (input, not output), and exits after the last write's callback; no mixing.
- The per-turn record is read, appended, and rewritten; safe because turns run one at a time.
- `recordingSpawner` now throws past its list; L's one-child callers still pass in the builder's gate (3162 pass, log kept outside the repository).
- Nothing to make cheaper.

## The builder's calls

1. The agent refuses every mode but `read-only` itself: sound (fail closed, prototype-safe); a second gate beside D's (M4).
2. A malformed thread ID ends the session with `null` and drops that turn's reply: sound; D logs it as `exit signal`, which misleads (M1's note).
3. When a session ends, exit 0 without a usable turn: not a server correctness bug today, since nothing reads the code; misleading once anything shows it; smallest fix in M1.
4. The thread fixed by the first turn: sound, and the safer reading (a later event cannot redirect the session); untested (M3).
   If K4 shows `resume` answers a new ID that carries the newer history, this call loses context from the third turn on, not safety.
5. The reply is the last `agent_message`, `""` if none: sound, matches Claude Code; it also means an event-name mismatch with the real binary shows as empty replies, never an error, so K4 item 2 must compare the reply text, not only the exit status.
6. A later spawn failure ends the session with `null`, unlogged: acceptable; D logs `exit signal`.
7. Each input ends with a newline: sound.
8. The executable's elements not rechecked: sound; `parseConfig` is the one check and D builds `LocalStart` from the parsed config.
9. `jsonObject` moved and reused: sound, behaviour unchanged.
10. `CODEX_THREAD` without the `u` flag: sound; no `m`, so `$` is end of input.

## The real-binary list (dispatch's question)

Not complete; add, besides I1's three checks:
- the runner killed with SIGKILL during a turn: the turn's process group runs to the turn's end with the token in its environment, then exits (plan section 11 asks K4 for this; the list omits it);
- a non-git folder (M5);
- a command whose output is several MiB: the length of the `item.completed` line against `LINE_LIMIT`;
- item 2 compares the reply's text with what was asked, so an event-name difference (an older Codex printed, to my recollection, `item_type` and `assistant_message`; unverified) is caught.

Could an answer invalidate the design?
- Items 6 and 7, as the builder suspects and as I also recall (unverified): Codex's default `shell_environment_policy` drops variables whose names contain `KEY`, `SECRET`, or `TOKEN`, and `read-only` on Linux denies network sockets to commands (seccomp), loopback included; on macOS the profile denies network too.
  If both hold, a `read-only` Codex session never reaches the lodge server: no `lodge` command acts as the session (A2-1, call 16), it starts nothing (calls 7, 8), and it reports nothing except through the relay.
  X's design survives that, because replies travel on standard output; what it breaks is any later slice (O, T) that expects a Codex session to call lodge, and the reason for giving Codex `LODGE_TOKEN` at all.
- I1's checks: a resume turn that does not hold `read-only`, or a folder config that starts `notify` or MCP programs, invalidates the claim that Codex is safe to run unattended in `read-only`; that is a fix round on X, possibly a design change (Codex sessions limited to one turn, or refused in folders with `.codex/`).
- `resume` not reading the prompt from standard input: the message would have to become an argument, which call 14 forbids; that is a design change, not a table row; item 1 covers it only if the coordinator reads `exec resume --help` for the prompt's `-` explicitly.

## For the author

- If K4 confirms items 6 and 7, whether a Codex session that cannot reach lodge is wanted as it is (answers in its thread only), and whether it should still receive `LODGE_TOKEN`: in `read-only` any command it runs can read `/proc/<codex pid>/environ` and say the token in a reply, which lands in the thread; for Claude Code that exposure buys the session's own lodge calls, for Codex it would buy nothing.
- F-12 for Codex names `runner.json`; a `read-only` Codex session also reads `~/.codex/auth.json` (her Codex sign-in) and can quote it in a reply that is relayed to the server; the plan's acceptance of F-12 should name it (the builder's "Also seen").
- A later turn that fails (a rate limit, a network fault) ends the whole session and its thread context; keeping the session and posting a fixed lodge sentence as that turn's reply would let her try again; product choice, cheap either way.

## Also seen

- The builder's report says `agent-codex.test.ts` has 16 tests; it has 15 (`bun test` on the file).
- `isObject` exists four times: `ts/src/api/args.ts:2`, `ts/src/cli/client.ts:6` (inline), `ts/src/core/settings.ts:28`, and `ts/src/runner/config.ts:39`; X reuses the runner's and adds none; one in `core` exported would serve all (before X, not X's).
- `ts/src/runner/agent-codex.ts:8` comment "workspace-write waits for K4 (plan call 15)" states a plan state rather than the code's fact; fine as a pointer.
- No turn timeout (builder's note): a Codex turn that never exits holds the session's queue until `stop`; D may want one.
- `codexAgent.replies()` inherits `Queue`'s single reader; D reads it once, so fine.
- A command run by Codex that reaches Codex's own standard output (for example through `/proc/<ppid>/fd/1`) could print a forged event line; whether Landlock lets it open that pipe is unverified; it would gain only what the session's own reply already gives, since the thread is fixed before any command runs.
- `ts/tests/runner/agent-codex.test.ts:150` pins exit code 0 for a session that could not continue; it changes with M1.
