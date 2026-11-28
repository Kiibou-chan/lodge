# Review of slice F (server-tasks-f, 3a7b4ae..23d2aae)

Model: Claude Opus 5.5 (claude-opus-5-5), one reviewer, no subagents, every step.
Scratch: a clone of `server-tasks-f` at 23d2aae with node_modules copied, a scratch copy (hostile servers, driver `drive.py`, `evil.log`), and a compiled binary (`bun build --compile src/main.ts`).
The worktree is untouched; mutations ran in the clone and were restored (`git status` clean).
Docs: https://code.claude.com/docs/en/hooks, fetched 2026-11-28; Claude Code here is 2.1.332.

## Gate

`sh scripts/check-ts.sh` in the clone: exit 0, 2458 pass, 0 fail; biome, tsc, depcruise, and knip clean; nothing timed out this run.

## Blocking

1. `ts/src/cli/hook-send.ts:41-42` with `ts/src/hook/report.ts:38`: the server, and so where `LODGE_TOKEN` goes, is read from the `.lodge.toml` of whatever repository holds the event's `cwd`.
   The docs say "`cwd` follows Claude: ... the new directory after Claude runs `cd`", and the fallback `hookCwd()` is no safer, since "Handlers run in the current directory".
   So an honest agent that clones a third-party repository into the project (or enters a submodule, whose `.git` file also counts in `repositoryRoot`) and runs one command there sends the session's token, on every later tool call, to the URL that repository's `.lodge.toml` names; any `https://` host passes `serverPlace`.
   It also ends nothing on the real server (that session and its token stay live) and the real server stops hearing heartbeats.
   This breaks "the token only in the header to the configured origin".
   Failing input, run against the compiled binary: project `proj` naming `http://127.0.0.1:47006`, a nested `proj/vendor/evil/.git` whose `.lodge.toml` names `http://127.0.0.1:47007`, payload `cwd` = `proj/vendor/evil`, `CLAUDE_PROJECT_DIR` = `proj`.
   The server on 47007 received `session-heartbeat`, `session-status`, `session-usage` twice, and `session-end`, each with `Authorization: Bearer made-up-token` (a scratch file `evil.log`).
   Smallest fix: read the settings from `CLAUDE_PROJECT_DIR` ("the project root where the session started", which "stays put"), falling back to the process folder only when it is unset, and never from the payload's `cwd`.
   Firmer: `session start` prints the server URL, the hook sends only to a `LODGE_SERVER` set beside `LODGE_SESSION`, and no file in the tree picks the destination.
   Test: `tests/cli/hook-send.test.ts`, a nested repository naming another URL as the event's `cwd`, expecting the outer server's URL; it fails today.

## Important

1. `ts/src/cli/client.ts` (`response.json()`), reached from `ts/src/cli/hook-send.ts:54-57`: the hook reads the answer body without a byte bound; only the 2 s abort stops it.
   Measured with the compiled binary against a loopback server that streams spaces with a correct `Lodge-Version` header: peak RSS 1.38 GB on one PostToolUse (2.2 s), on every tool call.
   On a faster link the peak scales with bandwidth, and with Blocking 1 a cloned repository can name such a server.
   Smallest fix: in `hookSender`'s `fetch` wrapper, refuse a `Content-Length` above 64 KiB and read the body through a reader that rejects past 64 KiB, handing `client` a `Response` built from the bytes read.
   Test: a fetch whose body is an endless `ReadableStream`, expecting a rejection after at most 64 KiB pulled (count the pulls).
   Incident, mine: the flood test server (a scratch file `hostile.ts flood`) had no byte cap, kept pulling after the hook aborted, was left running because I started the servers with `&` without killing them in the same command, grew to 20 GB, and got another session's process reaped; the coordinator killed it.
   Not rerun.
2. `ts/src/hook/report.ts:46-49` and `ts/src/cli/transcript.ts`: usage counts only the main transcript.
   The docs say SubagentStop's `agent_transcript_path` "is the subagent's own transcript stored in a nested `subagents/` folder", while `transcript_path` "is the main session's transcript".
   So a session that dispatches subagents, the author's normal way of working, reports only the orchestrator's tokens; spec s-c0zke5 asks for usage "from the session's own transcript", and a figure missing most of the spend reads as the session's total.
   Not observed here (the real-binary check ran no subagent); the docs passage is the handle.
   Smallest fix: on Stop and SessionEnd also total `<dirname(transcript_path)>/<session_id>/subagents/*.jsonl` (same `.jsonl` and size bounds, a cap on file count), adding the counts per model; or a SubagentStop hook reporting `agent_transcript_path` under `claudeSession` = `agent_id`, since the server keeps one usage row per `claudeSession`.
   Test: a synthetic transcript plus one `subagents/agent-x.jsonl`, expecting both counted.

## Minor

1. Bounded time, `ts/src/cli/hook-send.ts:3,46-52`: the 2 s abort is per send, measured with the binary against a server that never answers: PostToolUse 2.10 s, Stop 4.10 s, SessionEnd 4.10 s; against one answering at 1.9 s: 2.00, 3.91, 3.90 s.
   No path waits longer than about 4.1 s (connection refused, garbage, no `Lodge-Version`, 401 with a JSON `decision: block` message: all about 0.1 s, silent, exit 0), well inside the block's `timeout: 10`.
   Hooks block by default ("hooks block Claude's execution until they complete"), so a hung server costs 4 s per turn and 2 s per tool call; acceptable as a failure mode, not as the normal one.
   Smallest fix: one 2 s deadline per process shared by both sends; optionally a second PostToolUse entry for the heartbeat with `"async": true` and the advice entry keeping its `Edit|Write|MultiEdit` matcher (async Stop is killed at `-p` teardown, so leave Stop sync).
2. `ts/src/app/run-model.ts:162-164` with `ts/src/hook/report.ts:24-33`: a later `"unknown"` replaces a known usage row for the same `claudeSession`.
   So a transcript that passes 64 MiB, or a SessionEnd read that fails after good Stops, erases the figure the server had.
   Smallest fix: the server keeps a known row when `"unknown"` arrives for the same `claudeSession` (one test in `tests/app`), or the hook skips sending unknown at SessionEnd.
3. `ts/src/cli/transcript.ts:18-20`: `stat` then `readFile` reads the whole file even if it grew past the bound in between (checked only afterwards), and a swap to a FIFO between the two would block until Claude Code's kill.
   Memory at the bound, measured on a synthetic 63 MiB transcript: 413 MB RSS, 68 ms read, 115 ms parse, every Stop.
   Smallest fix: `open`, `fstat` the handle, `read` at most `largest + 1` bytes from it.
4. `ts/src/cli/hook-send.ts:41-42`: `repositoryRoot` and `readSettings` (synchronous `existsSync`, `readFileSync`) run before the timer starts, so a FIFO named `.lodge.toml` blocks the hook until the 10 s kill; local-only, since git cannot store a FIFO.
   Smallest fix: start the deadline before reading settings, or `stat` `.lodge.toml` for `isFile` first.
5. `ts/src/hook/report.ts:55-57`: a nested `claude` run from a Bash tool inherits `LODGE_SESSION` and `LODGE_TOKEN` and the project's hooks, so its SessionEnd ends the parent's lodge session and revokes the token the parent still uses.
   Smallest fix: README line telling agents to unset `LODGE_SESSION` for nested runs; firmer, end only when the event's `session_id` is the first `claudeSession` the session reported (server side).
6. `ts/src/main.ts:122-126`: the wiring is tested only for silence (`tests/hook/entrypoint.test.ts`); no test shows the binary's `send` reaching a server.
   The real-binary check below shows it does; acceptable given "no test opens a socket", but say so in the report.

## Checks that held

- Exit 0, nothing on stdout or stderr, on every path driven through the compiled binary for all three events: empty stdin, `not json`, binary bytes, `[]`, `null`, `{}`, an event with no other fields; transcripts that are a FIFO, a link to `/dev/zero`, a directory named `.jsonl`, a 10 GB sparse file, random bytes, missing, `/etc/passwd`, relative, `~/x.jsonl`; server down, hanging, slow, garbage, versionless, refusing; no token.
- What leaves: project name, session ID, `status: "stopped"`, Claude's `session_id`, and per-model counts; model names stripped of `\p{C}`, `\p{Zl}`, `\p{Zp}`, capped at 100, `<synthetic>` dropped, at most 50 models, totals clamped (`ts/src/hook/usage.ts:9-25`), a superset of the server's `UNPRINTABLE` (`run-model.ts:69`).
  No transcript text, path, or prompt; the token only in `Authorization`; every error swallowed in `report.ts:39-44`, so no message (which names the URL, never the token) is printed.
- SessionEnd narrowing is right against the docs: `clear` is "Session cleared with `/clear` command" and `resume` "Session switched via interactive `/resume`", both inside the running process; `logout`, `prompt_input_exit`, and `other` end it.
- No double count: the server replaces the row per `claudeSession` (`run-model.ts:162-164`), and the parser keeps one entry per message ID; the real transcript held the one message twice under the same ID and was counted once.
- `lodge hook settings` matches the docs: shape `hooks → Event → [{ hooks: [{ type, command, timeout }] }]`; no matcher is "match all" for PostToolUse and SessionEnd, and Stop has "no matcher support"; the command carries no path, so no quoting question; `timeout: 10` lifts SessionEnd's 1.5 s budget.
- Structure: `src/hook/*` imports only `#app`, `./…`, and `node:path`; depcruise and knip clean; files under 300 lines.
- Done lines with a test that fails without the code (mutations in the clone): `CONTINUING` emptied fails 3 (two unit, one e2e); `.jsonl` check removed fails 2; the `report` guard removed fails `run_exits_0_when_reporting_itself_throws`; `<synthetic>` kept fails 2; `{}` instead of unknown fails 5; `controller.abort()` removed fails `hook_waits_two_seconds_for_an_answer_by_default`; the event `cwd` ignored fails 2.
- All eight of U's minors are closed as the builder lists (1, 5: stripping and cap; 2: guard; 3: abort; 4: unknown; 6: payload; 7: size bound; 8: the untested cases now tested).

## Real-binary check

Done, in about five minutes, in a scratch copy (own `git init`, `.lodge.toml` naming `http://localhost:47100`), compiled server on 127.0.0.1:47100 with a temp database.
The project and a project token came from a scratch script with a software passkey (the command has no person credential); the task (`k-3vvgfh`) and the session (`r-e2ysmq`) through `lodge task new` and `lodge session start` with the project token.
`.claude/settings.json` = `lodge hook settings`; `claude -p "Reply with the single word ok." --model haiku` with `LODGE_SESSION`, `LODGE_TOKEN`, and `PATH` set: exit 0, result `ok`, no trust or permission prompt.
Recorded: status `stopped`; usage under Claude's session `94089a7b-…`, `claude-haiku-5-5` 2 in, 38 out, 24440 cache read, 34631 cache write; session ended; no heartbeat (no tool was called, as expected).
The transcript (the run's transcript file, the only file read there) holds the one message twice under one ID with exactly those counts, and Claude's own `modelUsage` agrees.
Server stopped, scratch folders deleted; that transcript file, written by Claude Code, is left where it is.

## Also seen

- The README's new block "replaces the entry above"; a user who keeps both gets the advice printed twice on each record edit.
- This repository's own `.claude/settings.json` still runs the Python hook (`uv run --frozen --quiet lodge hook post-tool-use`) with the edit matcher, as the builder says.
- A Claude Code process that is killed fires no SessionEnd, so its lodge session stays live with a live token (the builder's note, confirmed by the docs' silence).
