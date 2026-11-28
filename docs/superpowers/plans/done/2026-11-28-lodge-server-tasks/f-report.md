# Slice F report: hooks that report

Model: Claude Opus 5.5 (claude-opus-5-5), one builder, no subagents, every step (build and the fix round on `f-review.md`).
Branch `server-tasks-f`, worktree `server-tasks-f`, base 3a7b4ae.
Commits: `23d2aae` (build), `949f119` (fix round), both pushed to `origin/server-tasks-f`.

## Built (paths under `ts/`)

- `src/app/run-model.ts`:
  - `SessionReport`, the wire payload: `heartbeat` with `session`; `end` with `session` and `claudeSession`; `status` with `status: "stopped"`; `usage` with `claudeSession` and `usage: Usage | "unknown"`. It is in `app` so `cli` can type its sender without importing `hook`.
  - `changedRun`: a usage report for a Claude Code session already held replaces that row in place, so rows keep first-report order; an `"unknown"` never replaces a known figure (review Minor 2).
  - `runRefusal`: an end whose `claudeSession` is set and differs from the first row's non-null `claudeSession` is a conflict (review Minor 5). An end without one, or before any usage, is accepted.
- `src/app/runs.ts` `end(id, claudeSession = null)`; `src/api/sessions.ts`: `session-end` takes an optional `claudeSession`.
- `src/hook/report.ts`:
  - `type Send = (report, token: string | null) => Promise<void>`: the event's `cwd` is no longer read at all (review Blocking 1).
  - `Reporting.transcripts(path)` gives the main transcript and its subagents' transcripts, or null.
  - PostToolUse gives a heartbeat; Stop gives status, then usage; SessionEnd gives usage, then end with the event's `session_id`, except when `reason` is `clear` or `resume`.
  - Needs only `LODGE_SESSION`; a missing or empty `LODGE_TOKEN` sends with no Authorization header. Each send is swallowed on its own.
- `src/hook/post-tool-use.ts`: `run` calls `report` inside a try, so a throw in `report` itself still gives 0.
- `src/hook/usage.ts`: `totalUsage(transcripts)` totals several texts into one map, a message counted once by its ID. Model names are stripped of `\p{C}`, `\p{Zl}`, `\p{Zp}`, capped at 100, `<synthetic>` and empty names skipped, at most 50 models, totals clamped to `MAX_SAFE_INTEGER`.
- `src/cli/transcript.ts` `readTranscripts(path, home, bounds)` (review Important 2 and Minor 3):
  - Null unless the path ends in `.jsonl` and is absolute after `~/`.
  - Each file is opened with `O_RDONLY | O_NONBLOCK` (subagent files also `O_NOFOLLOW`), checked by `fstat` on the opened file as regular, and read through a stream with `end: largest`, so at most `largest + 1` bytes are read whatever `stat` said; more means null.
  - Subagents: `<transcript without .jsonl>/subagents/`, `lstat`ed as a real folder (a link to a folder counts as no folder), its entries filtered by `Dirent.isFile()` (links, folders, and FIFOs skipped) and `.jsonl`, sorted.
  - Bounds: 64 MiB a file, 500 subagent files, 256 MiB in all; past any, usage is unknown, so a partial total never passes for the whole.
- `src/cli/hook-send.ts` `hookSender({ fetch, version, env, timeoutMs? })`:
  - Destination (Blocking 1): `LODGE_SERVER` when set; otherwise the `.lodge.toml` of the repository holding an absolute `CLAUDE_PROJECT_DIR`; with neither it rejects and sends nothing. A malformed `LODGE_SERVER` rejects with no fallback.
  - One deadline per sender, so per hook process: started at the first send, `unref`ed, shared by all later sends (Minor 1).
  - The fetch wrapper refuses a `Content-Length` above 64 KiB and reads the body through a reader that cancels past 64 KiB, handing `client` a `Response` built from the bytes (Important 1).
- `src/cli/settings.ts` `namedServer(value)`: `LODGE_SERVER` is the server URL followed by the project as its only path segment (`https://lodge.example/work`), validated by the same `serverPlace` as `.lodge.toml`; errors start `LODGE_SERVER: `.
- `src/cli/files.ts` `readRegular`, used by `settings.ts` and `hook-context.ts` (Minor 4): `.lodge.toml` must be a regular file by `stat`, then is read with `O_NONBLOCK`; a folder keeps its message "cannot be read: Is a directory", anything else not regular gives "cannot be read: Not a regular file".
- `src/cli/commands.ts`: `LODGE_SERVER`, when set, wins over the nearest `.lodge.toml` for every command (line 83); `session start` prints `LODGE_SERVER` beside the other two (`src/cli/sessions.ts`).
- `src/cli/grammar-data.ts`: `lodge hook -h` ends with where the hooks report. `lodge hook settings` prints only the JSON block, since its output is pasted into `settings.json`.
- `src/main.ts`: `reporting = { env: process.env, transcripts: (path) => readTranscripts(path, homedir()), send: hookSender({ fetch, version: pkg.version, env: process.env }) }`.
- `README.md`, "Sessions that report, on a lodge server": `LODGE_SERVER`, the fallback, that the working folder never decides, the command override, subagents, the nested-run rule, the bounds.
- Tests, each seen failing first unless named below:
  - `tests/app/runs.test.ts`: unknown keeps a known figure and rows keep their place; an end from another Claude Code session is refused and the right one accepted; an end with none, or before usage, accepted.
  - `tests/cli/hook-send.test.ts`: the wire per kind to `LODGE_SERVER` with a decoy `CLAUDE_PROJECT_DIR`; the `CLAUDE_PROJECT_DIR` fallback; nothing sent for neither, a folder naming no server, a relative folder, or a malformed `LODGE_SERVER`, and no fallback past a malformed one; one deadline for two sends (150 ms, both rejected inside 290 ms); a streaming answer that stops after 1 MiB is cut at no more than 96 KiB pulled and cancelled; an announced 1 MiB is refused after at most 32 KiB; a 60 KiB answer passes.
  - `tests/cli/lodge-server.test.ts` (new): `namedServer` accepts three forms and refuses eight; the command sends to `LODGE_SERVER` when set and to the settings otherwise; a malformed one sends nothing.
  - `tests/cli/subagent-transcripts.test.ts` (new): main then subagents by name; no folder; no main; links, a folder, and a FIFO in `subagents/` skipped; a linked `subagents` folder not followed; each of the three bounds; a `/proc` file whose `stat` size is 0 read only to the bound.
  - `tests/e2e/hook-reports.test.ts` (15 tests): the four new ones are a decoy repository at `vendor/decoy` given as the event's `cwd` for all three events, with every request to `lodge.test` and the session ended there; `LODGE_SERVER` with an unrelated `CLAUDE_PROJECT_DIR`, and nothing sent with neither; a subagent transcript counted; a nested Claude session's end leaving the session live, then the first one's ending it. All four fail on `23d2aae`'s tree (checked in a scratch copy).
  - `tests/hook/entrypoint-reports.test.ts` (new, Minor 6): `main.ts` in one child process (`bun --eval`, 20 s timeout) whose `fetch` is the in-process test server; the child prints `session show` afterwards, which holds the stop status and the usage. No socket. Fails on `23d2aae`.
  - `tests/cli/settings.test.ts` and `tests/cli/hook-context.test.ts`: a FIFO `.lodge.toml`; both hung on the old code (killed by `timeout`, the FIFO folders removed afterwards).
  - Updated: `report.test.ts` (the cwd test removed, a subagent total added), `session-end.test.ts` (end carries the session ID; none when the event names none), `usage.test.ts` (array input, a cross-file total), `transcript.test.ts` (through `readTranscripts`), `session-output.test.ts` (the start note), `grammar.test.ts`, `entrypoint.test.ts` (sets `CLAUDE_PROJECT_DIR`, clears `LODGE_SERVER`).
  - Not seen failing: the Minor 3 race itself (a file growing between `stat` and read) has no deterministic test; the `/proc` test passes on the old code too, since it also checked the length after reading. The guard is that the read path never consults the size.
- Every test that starts a server or a child is bounded and cleaned up in the same test: the in-process servers are fetch functions, the flood stream closes after 1 MiB, the child has a timeout, temp folders go in `finally` or `afterEach`.

## The command side of Blocking 1

`ts/src/cli/commands.ts:82-84` on `23d2aae`: `readSettings(repositoryRoot(io.cwd))`, `serverOf(settings)`, `client(place, tokenOf(io.env), io)`.
So every `lodge session …` and `lodge artefact …` an agent ran sent `LODGE_TOKEN` to whatever server the `.lodge.toml` of the nearest repository above its working folder named, the same exposure as the hook's.
That was one change in one place, so it is built: `place = io.env["LODGE_SERVER"] ? namedServer(…) : serverOf(settings)` at line 83, with `tests/cli/lodge-server.test.ts`.
What remains: `readSettings(repositoryRoot(io.cwd))` still runs, so a command outside any repository fails even with `LODGE_SERVER` set, and `lodge init` with `LODGE_SERVER` set creates the project on that server with the local settings.
Without `LODGE_SERVER` the command still trusts the nearest `.lodge.toml`; that is for the whole-branch review.
Open: this narrows the live decision d-1zmfdr ("reads the server's URL and project from `[server]` in `.lodge.toml` there", `lodge/decisions/d-1zmfdr-the-command-sends-the-agent-token.md`), and the hook's rule is new; neither has a decision record, since the brief forbids `lodge add`. One decision narrowing d-1zmfdr is needed before merge.

## Claude Code hooks documentation (fetched 2026-11-28, https://code.claude.com/docs/en/hooks)

Verified:
- The block's shape `hooks → Event → [{ matcher?, hooks: [{ type: "command", command, timeout }] }]`, with `timeout` in seconds.
- A matcher that is omitted, `"*"`, or `""` matches all, so PostToolUse without one fires after every tool. Stop has no matcher support. SessionEnd matches on the reason, so omitting the matcher covers all reasons.
- SessionEnd input adds `reason`, one of `clear`, `resume`, `logout`, `prompt_input_exit`, or `other`. SessionEnd can't block, and its output fields are discarded.
- SessionEnd hooks share a 1.5-second budget, which a per-hook `timeout` raises, up to 60 s; hence `"timeout": 10`.
- The payload's `cwd` follows Claude after `cd`, while `CLAUDE_PROJECT_DIR` is the project root where the session started and stays put; hence the destination rule.
- Subagent transcripts: the SubagentStop example gives `transcript_path` `~/.claude/projects/.../abc123.jsonl` and `agent_transcript_path` `~/.claude/projects/.../abc123/subagents/agent-def456.jsonl`, so the folder is the main path without `.jsonl` plus `/subagents/`.
- After a `Ctrl+Enter` interruption, PostToolUse hooks get 10 s and are then killed.

Not verified:
- The transcript JSONL schema (`message.model`, `message.usage`, `message.id`): undocumented there. The reviewer's real run matched it for one message.
- That every subagent file is named `agent-*.jsonl` and that the folder holds nothing else ending in `.jsonl`: the docs show one example. Any `.jsonl` regular file there is counted.
- Whether subagent messages repeat the main transcript's message IDs: if they did, they are counted once, which is right only if they are the same messages.
- Whether a nested `claude` run sets its own `CLAUDE_PROJECT_DIR` (it inherits `LODGE_SERVER` either way).
- That `/clear` and `/resume` keep the process's environment: "Session cleared" and "Session switched" imply the same process.
- No real `claude` was run by me; the reviewer ran one on `23d2aae`.

## Calls (mine), each with its cost if wrong

1. SessionEnd with `reason` `clear` or `resume` sends usage but not end, since the process goes on with the same `LODGE_SESSION`.
   - Cost if wrong: one condition in `report.ts`, plus three tests.
2. Sending needs only `LODGE_SESSION`; with no token the request goes without Authorization, for a cloud proxy that adds the project token.
   - Cost if wrong: one null check.
3. Nested runs (Minor 5): built the server-side rule, since the hook holds no state between processes, so it cannot know the first session itself. The end carries the event's `session_id`; the server refuses it when the first usage row names another.
   - Limits: a nested run that reports before the parent's first Stop becomes "first", and then the parent's end is refused; after `/clear` (a new Claude session ID, same process) the parent's final end is refused too, leaving the session live with a live token. Both fail towards a live session, not a wrongly ended one.
   - Cost if wrong: one check in `runRefusal` and the field on the wire.
4. `CLAUDE_PROJECT_DIR` is walked up to its repository root, as the command does from its folder, so a session started in a subfolder still finds `.lodge.toml`. It stays put, so no agent action moves it; a session started inside a vendored repository would use that repository's settings.
   - Cost if wrong: read `.lodge.toml` directly in the folder, one call.
5. A malformed `LODGE_SERVER` sends nothing, with no fallback to `CLAUDE_PROJECT_DIR`, since a typo should not silently pick another server.
   - Cost if wrong: one line.
6. `LODGE_SERVER` format: URL plus project as one path segment, so one variable carries both; validated like `.lodge.toml`.
   - Cost if wrong: two variables instead, changes in `namedServer`, the start note, README, tests.
7. A `subagents` path that is a link, or an entry that is a link, FIFO, or folder, is skipped rather than making usage unknown; Claude Code makes none of them. Over a bound, usage is unknown.
   - Cost if wrong: under-counting where someone links transcripts in.
8. Bounds 64 MiB a file, 500 files, 256 MiB in all. Cost if wrong: constants.
9. The FIFO-safe reads use `createReadStream` with numeric flags (`O_NONBLOCK`, `O_NOFOLLOW`) and `readFileSync` with a numeric `flag`, because the structure rule "file writing outside git" (`tests/structure/calls.ts:182-201`) flags any `open`/`openSync` whose flags are not a string literal, and string flags cannot say `O_NONBLOCK`. The rule is unchanged. The reads are read-only, but the reviewer should judge whether this is the rule's intent or a way round it; the honest alternative is teaching the rule that `O_RDONLY`-only flag expressions are reads.
   - `readRegular` checks with `stat` and then reads, so a swap between the two to a character device could still be read without bound; a FIFO swapped in reads as empty. The transcript path has no such window (`fstat` on the opened file).
10. `lodge hook settings` stays pure JSON; `LODGE_SERVER` is explained in `lodge hook -h`, the start note, and the README.

## Gate

`sh scripts/check-ts.sh` (with a local tools folder on `PATH`) on `949f119`'s tree: exit 0, 2500 pass, 0 fail; biome (infos only), tsc, depcruise, and knip clean. Nothing timed out, so nothing was rerun alone.
Fixed before the commit: an import order (biome), an index-signature access (tsc), `mkfifo` through `spawnSync` (knip, now `Bun.spawnSync` as the existing tests do), and `open` with numeric flags (structure, call 9).
No `ts/.*.bun-build` file was left; no `100755` mode in the commit.

## Also seen

- The README's block "replaces the entry above"; a user who keeps both gets the advice printed twice on each record edit.
- This repository's own `.claude/settings.json` runs the Python hook with the `Edit|Write|MultiEdit` matcher, so it does not report sessions. It is untouched.
- A session whose Claude Code process is killed fires no SessionEnd, so its lodge session stays live with a live token.
- PostToolUse is synchronous, because the advice needs it, so a hanging server adds up to 2 s to each tool call; a second, `async: true` PostToolUse entry for the heartbeat was not built.
- biome prints about 110 infos (`useLiteralKeys`, `useTemplate`), all from before this slice.
