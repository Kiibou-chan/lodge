# Review of slice U (server-tasks-u, d0cb3b8)

Model: Sonnet 5.5 (claude-sonnet-5-5). Mutations run in a scratch copy under the scratchpad `review-u/`; the worktree is untouched.

## Blocking

None.

## Important

None.

## Minor

1. `ts/src/cli/transcript.ts:4-12`, `readTranscript` accepts any absolute or `~/` path, and `totalUsage` (`ts/src/hook/usage.ts:35-39`) turns any JSON line shaped `{"message":{"model":S,"usage":{}}}` into a key `S`.
   So a `transcript_path` pointed at a file holding such a line puts that line's `model` string, of unbounded length and content, into the usage payload that F will send.
   Content other than that one field cannot leak (counts are numbers, other lines are dropped), and the hook input comes from Claude Code itself, so the exposure is narrow.
   Smallest fix: refuse a path not ending `.jsonl`, and in `totalUsage` skip a model name longer than 128 characters or with control characters (add one test each).
2. `ts/src/hook/post-tool-use.ts:116`, `await report(payload, reporting)` is outside any try, so a throw from `report` itself (not from `send` or `transcript`, which are guarded) would reject `run` and the hook would not exit 0.
   Nothing throws today, since `reporting.env` is `process.env`.
   Smallest fix: wrap the call in `try { ... } catch { return 0; }`; one test with an `env` whose getter throws.
3. `ts/src/hook/report.ts:48-52`, each `send` is awaited in sequence with no timeout of its own, so an unreachable server stalls every tool call (PostToolUse) and every stop by up to two sends.
   F's plan names a short timeout, so this is F's to bind; say so in F's brief so the timeout lands in `send` and not nowhere.
4. `ts/src/hook/usage.ts:28-29` plus `report.ts:41-46`, a transcript with no parsable usage lines answers `{}` (not `"unknown"`), including a file of pure garbage or a zero-byte file.
   Spec s-a2y9t3 says unknown only when the transcript cannot be read, so `{}` for a readable file is defensible, but a zero-byte file at a Stop is more likely "not yet flushed" (the report's own point about asynchronous writes) and `{}` would let the server show zero.
   Smallest fix: answer `"unknown"` when `totalUsage` returns no models, or have the server treat `{}` as unknown; decide before F.
5. `ts/src/hook/usage.ts`, an entry whose model is `<synthetic>` (Claude Code writes these for local error or interrupt messages, as far as I know; not verified against the docs) would count as its own model row of zeros.
   Smallest fix: if confirmed, skip it; otherwise leave.
6. `ts/tests/hook/report.test.ts` `run_without_a_session_behaves_as_before`: its payload has no `hook_event_name`, so nothing would be sent even if the session check were deleted; the real guard is `report_sends_nothing_with_%s`.
   Smallest fix: add `hook_event_name: "PostToolUse"` to that payload.
7. `ts/src/cli/transcript.ts:10`, no size cap (the report's decision 7); a multi-hundred-megabyte transcript is read whole at every stop.
   Smallest fix: later, read only when `size` is under a cap and answer null above it, or stream lines.
8. Untested: `~/` alone or `~` without a slash (falls to the relative check and answers null, correct but unasserted); a Stop with the same message ID under two different models (last wins); a symlink to a real file (followed); `report` with `reporting.env` holding a non-string.

## Checks that held

- Parser: per-model sums, repeat ID counted once with the last line winning, truncated last line skipped, lines without model or usage skipped, a bad count read as 0, `__proto__` safe. Mutation "first line wins" fails `usage_counts_a_message_once_when_its_id_repeats_across_lines` for the right reason.
- Unreadable file answers `"unknown"` three ways (null, throw, no path), never zero.
- With `reporting === null` (the shipped state, `main.ts` untouched) `run` parses, advises, prints, and returns 0 exactly as before; the advice body moved unchanged into `advise`.
- Token: only the second argument of `send`; no URL, log, or `Report` field. Mutation "token added to heartbeat" fails `report_payloads_never_carry_the_token` and the advice-unchanged test.
- Structure: `.dependency-cruiser.cjs`, `knip.json`, `tests/structure/` untouched; every file under 300 lines; comments none; no user-facing text, so no British English or em-dash issue (test strings are clean).

## Builder's calls against the specification

1. Status `"stopped"`: s-c0zke5 says only "status at each stop"; slice B's plan names no vocabulary (it says "status"). Not wrong, but fix B's status set before F, or F maps it.
2. No token means no report: consistent with s-n242p0 (reports go through the API, which needs the token); silent misconfiguration is a usability cost only.
3. `claudeSession` in usage: not in the spec or in B's operation list; B's `report usage` must accept it or F drops it. Flag to B's coordinator.
4. Event from `hook_event_name`: correct per the builder's check of the hooks documentation; the grammar still lacks `lodge hook stop`, which F's plan covers ("Stop" settings block).
5. Open point on the last turn never counted (asynchronous transcript write) is real and contradicts the spirit of s-c0zke5 ("usage from the session's own transcript"); needs the ruling the report asks for (a SessionEnd hook is the likely route).
