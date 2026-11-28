# Slice U report: hook events and usage

Model: Claude Opus 5.5 (claude-opus-5-5), one builder, no subagents.
Branch `server-tasks-u`.

## Hooks documentation (fetched 2026-11-28, https://code.claude.com/docs/en/hooks)

- Verified: common fields `session_id`, `transcript_path`, `cwd`, `hook_event_name` (plus `permission_mode` and others); PostToolUse adds `tool_name`, `tool_input`, `tool_response`, `tool_use_id`, `duration_ms`; Stop adds `stop_hook_active`, `last_assistant_message`, `background_tasks`, `session_crons`.
- Verified: exit 0 is success; exit 2 on Stop prevents Claude from stopping; other non-zero codes leave a hook error notice in the transcript. So exit 0 always and no stderr.
- Verified, and it matters: the docs say the transcript is written asynchronously and "isn't guaranteed to include the final message at Stop time". Usage at a stop can therefore lag by the turn just finished; it catches up at the next stop, except for the session's last turn.
- Not verified: the transcript JSONL format is not documented there (no schema for `message.model`, `message.usage`, `message.id`). The parser follows the brief's description and is tolerant.

## What was built

Commits on `server-tasks-u`: `8a4a5f9` (parser), `8cb2c58` (events, payloads, transcript reader), `d0cb3b8` (file modes back to 100644).

- `ts/src/hook/usage.ts`: `totalUsage(transcript: string): Usage`, pure, totals per `message.model` over the JSONL text. Skips unparsable lines (a truncated last line included), lines without a model or a usage object, and reads a count that is not a non-negative safe integer as 0. A repeated `message.id` counts once, the last line seen for that ID winning; lines without an ID each count. Model names are own keys (a model named `__proto__` is safe).
- `ts/src/hook/report.ts`: `report(payload, reporting)`. PostToolUse gives a heartbeat; Stop gives a status, then usage (the transcript's totals, or `"unknown"` when the path is missing or the reader answers null or throws). Each `send` is awaited and its failure, rejected or thrown, is swallowed, so a failed status still sends the usage. Other events (SubagentStop, SessionStart, a missing `hook_event_name`) send nothing.
- `ts/src/hook/post-tool-use.ts`: `run` gains an optional sixth parameter `reporting: Reporting | null = null`; the advice moved unchanged into `advise`, run first, then the report. The texts in `texts.ts` are untouched.
- `ts/src/cli/transcript.ts`: `readTranscript(path: string, home: string): Promise<string | null>`; null for a relative or empty path, a missing file, a folder, a dangling link, or a named pipe (checked with `stat` first, so it never blocks); a leading `~/` is expanded with `home`; bytes that are not UTF-8 become U+FFFD so the other lines still count.
- Front doors: `#hook` exports `report`, `totalUsage`, and the types `Report`, `Reporting`, `Send`, `TokenCounts`, `Usage`; `#cli` exports `readTranscript`.
- `main.ts` is not touched: nothing passes `reporting` yet, so the shipped hook behaves exactly as before. Slice F builds the `Reporting` in `main.ts` with `env: process.env`, `transcript: (path) => readTranscript(path, homedir())`, and its `send`.
- Tests: `ts/tests/hook/usage.test.ts` (7), `ts/tests/hook/report.test.ts` (each event's payload, unknown usage three ways, the four missing-credential cases, other events, failing sends, the token absent from every payload, advice output identical with and without reporting), `ts/tests/cli/transcript.test.ts` (5). Each failed first on the missing export.

## Signatures slice F binds (verbatim)

```ts
export interface TokenCounts {
  readonly input: number;
  readonly output: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
}
export type Usage = Readonly<Record<string, TokenCounts>>;
export type Report =
  | { readonly kind: "heartbeat"; readonly session: string }
  | { readonly kind: "status"; readonly session: string; readonly status: "stopped" }
  | {
      readonly kind: "usage";
      readonly session: string;
      readonly claudeSession: string | null;
      readonly usage: Usage | "unknown";
    };
export type Send = (report: Report, token: string) => Promise<void>;
export interface Reporting {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly transcript: (path: string) => Promise<string | null>;
  readonly send: Send;
}
export async function report(payload: unknown, reporting: Reporting): Promise<void>
export async function run(read, out, context, resolve, cwd, reporting: Reporting | null = null): Promise<0>
export async function readTranscript(path: string, home: string): Promise<string | null>
```

The token travels only as `send`'s second argument, never inside a `Report`, so logging a report cannot leak it.

## Decisions the plan did not settle (mine)

1. Status at a stop is the fixed value `"stopped"`. Cost if wrong: slice B's status vocabulary may differ; F maps one string.
2. A session ID without a token (or an empty one) reports nothing, as if no session were set. Cost if wrong: a misconfigured session is silent rather than refused by the server; nothing is lost that a refused call would have kept.
3. The usage payload carries Claude Code's own `session_id` as `claudeSession`. The totals are cumulative per transcript, so the server should replace, not add, per `claudeSession`, and sum across them (a `/clear` or a resume starts a new transcript). Cost if wrong: one ignored field.
4. A repeated message ID keeps the last line's usage rather than the first. Cost if wrong: the output count of a streamed message may differ slightly.
5. The event is read from `hook_event_name` on stdin, not from the command's argument; a payload without it reports nothing. The grammar (`lodge hook {post-tool-use}`) and `commands.ts` are not touched, so a `lodge hook stop` command is slice F's, alongside `lodge hook settings`. Cost if wrong: F adds `stop` to `grammar-data.ts` and the dispatch in `commands.ts` (two lines).
6. Heartbeats carry only the session, not the tool name or input (tool input can hold secrets). Cost if wrong: none for the spec as written.
7. `readTranscript` reads the whole file into memory; no size cap. Cost if wrong: a very long session's transcript (hundreds of MB) costs that much memory per stop.

## Open points

- Usage at a stop can miss the turn just finished (docs: the transcript is written asynchronously). The session's last turn is never counted unless something reads the transcript later (a SessionEnd hook, say). Worth a ruling before F.
- Subagent usage: the main transcript's lines are all counted; whether subagent transcripts live in separate files, and so are missed, is not verified (no real transcript may be read).
- No spec disagreement found: s-a62w0p (lodge does not read Claude Code session state) is consistent with reading the transcript the hook is handed, which s-c0zke5 asks for.
- The worktree's file system reports every file as mode 755 (chmod has no effect), so `git status` shows every tracked file modified and an explicit-path commit records a mode change. Fixed for slice U's files with `git update-index --chmod=-x` in `d0cb3b8`; other slices in the same file system will hit it.

## Gate

`sh scripts/check-ts.sh` from the worktree root on `8cb2c58` (load average 17): biome, tsc, depcruise, knip clean; `bun test` 2186 pass, 1 fail, 2187 tests across 195 files. The failure is `tests/api/challenge-limit.test.ts` ("1001 sign-in options retain exactly the newest 1000 challenges", 5008 ms, the 5 s timeout); with `--timeout 60000` alone it passes 2 of 2. `d0cb3b8` changes modes only.
