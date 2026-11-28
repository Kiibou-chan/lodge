# Step 4, wave 4: merge of slices K and O into `server-runner`

Model: Claude Opus 5.5 (integrator, merge judgement) for every step, no subagents.
Worktree `server-runner`, base c608c01, pushed head `ac962b1`.
Order: `server-runner-k` 789e3cc, then `server-runner-o` 8e9b5ee.

## Commits on `server-runner` (first parent, oldest first)

1. `63374ac` merge of K.
2. `897f90d` merge of O (its message keeps Git's `# Conflicts:` lines; pushed before it was noticed, left as is).
3. `efba909` join 1, the one printer of why a session ended.
4. `d96765b` join 3, one table of refusal sentences, one sentence for a start that never ran.
5. `676a296` join 2, the token tests.
6. `ac962b1` O's Biome override narrowed.

## Conflicts and resolutions

- K: none; the merge was clean.
- O: `ts/src/app/dispatch.ts`, `endIn`.
  K added a `reason` parameter (the agent's text goes on the named session's run), O added `stopNamed` (session-end stops the named session's own process unless its runner reported the exit).
  Union: `endIn(project, named, stopNamed = false, reason = null)` passes both to `endTree`; `exited` calls `endIn(project, placement, false, cleanedReason(reason))`, `sessionEnded` passes `!exits.has(...)`.
  O's `relayedUpTo` guard (no cursor move for an exited or given-up session) and K's `exited(machine, session, _code, reason)` signature both kept.
- O's new `tests/api/runner-wiring.test.ts` sent an `exited` frame without K's required `reason`; `tsc` refused it (TS2345), fixed with `reason: null` in the merge.

## Joins

### 1. `endReason`, one printer (`efba909`)

- `endReasonLine(reason: unknown): string | null` in `ts/src/core/runner-frames.ts` is the one printer.
  A runner code prints `why it ended, in lodge's words: <RUNNER_ENDS[code]>`; an agent's text prints `why it ended, in the agent's own words: "<text>"`, cleaned by `oneLine`, trimmed, bounded to `REASON_LIMIT` (2048) code points, quoted with `JSON.stringify`.
  Anything else (an unknown code, an inherited name such as `toString`, text under the runner, a blank or missing text, another writer, a string) prints nothing.
- Readers: the page's data (`runner-operations.ts` `listed` gives `whyEnded`, null while the placement is live), `lodge session show` (`cli/sessions.ts`), and the runner's own end line (`runner/log.ts` `endLine`).
  The page (`page-sessions.js` `endedLine`) shows the server's line with its first letter capitalised and computes nothing itself.
- Removed: O's local `EndReason` type, `bounded`, the `REASON`/`CODE` constants and the `endReason()` cast in `runner-operations.ts`; O's local printer and cast in `cli/sessions.ts`; the bare-code line ("Ended by its runner: <code>").
- Ruling: the agent's text is bounded at `REASON_LIMIT` (2048), not O's 500, since the frame check, the store, the log, the page, and the CLI then hold one bound (`runner-frames.ts`, `REASON_LIMIT`); cost if wrong: a page line up to 2048 characters long.
- Ruling: the runner's end line uses the same printer, so three readers have one implementation; cost if wrong: the runner's log line changes wording (`log.test.ts`, `daemon-sessions.test.ts` pin it).
- Tests: new `tests/core/runner-sentences.test.ts` (the printer's cases, the table); updated `tests/runner/log.test.ts`, `tests/runner/daemon-sessions.test.ts`, `tests/api/page-session-controls.test.ts` (code `no-thread`), `tests/api/page-sessions.test.ts` (the 2048 bound, quoted text), `tests/cli/session-output.test.ts` (an unknown code prints nothing), `tests/api/runner-operations.test.ts` (`whyEnded: null`), and `tests/api/runner-wiring.test.ts` `an_exited_reason_reaches_the_sessions_list_through_the_one_printer` (a frame's reason end to end into `sessions`).
  Failing first: the page tests failed on the old wording (5 tests); the new core test failed to load before `endReasonLine` was exported; the wiring test was mutation-checked (printer bypassed in `listed`, it fails).

### 2. Tokens (`676a296`)

- A Codex start mints nothing for the runner: `dispatch-launch.ts` asks for a token for `claude-code` only (K's line), the run's own token is revoked at once as a cloud one is, and a refused or lost Codex start ends with no error.
  A Claude Code start's token is revoked on every failure path: refused and lost both go through O's `unstarted`, which ends the run (`endRun` revokes; `revokeTokenIn` answers false when nothing is live, so a second revoke is harmless).
- New `tests/api/runner-tokens.test.ts`, 6 tests on the real SQLite world: refused and lost for each agent (status 200, `kind: "refused"`, no live token, Codex's `start.token` null, Codex placement no longer live), and a started session of each agent (Claude Code holds 1 live token, Codex 0).
  These guard behaviour that already held, so they could not fail first; checked by mutation instead: removing `endRun` from `unstarted` fails the Claude Code refused and lost cases, minting for Codex fails the Codex cases.
- Not tested apart: the orphan path (the starter ended, answer null) for Codex; it runs the same `unstarted` code.

### 3. One table for refusal sentences (`d96765b`)

- `REFUSALS` in `runner-frames.ts` is now a table from each of the 11 codes to one sentence of lodge's; `Refusal = keyof typeof REFUSALS`, `isRefusal` guards the frame check in `runner-messages.ts`.
- `neverStarted(session, answer)` in `dispatch-unstarted.ts` gives the one sentence for a start that never ran, used both as the launch's answer (`dispatch-launch.ts` `begin`, `refused(neverStarted(...))`) and as the note closing its thread.
  A refusal reads `the runner refused it (busy: every folder of the project on the runner is running a session)`; the code stays beside its sentence as a handle to the runner's log line.
- Ruling: one sentence for both readers, since O had two wordings for one event; cost if wrong: the launch form shows the thread's longer note.
- Tests: the table's keys and their one-line form in `runner-sentences.test.ts`; `runner-wiring.test.ts` refused and lost `why` now equal `neverStarted`; `dispatch.test.ts` failed first on the missing code, fixed by printing the code beside the sentence.

### 4. `dispatch-launch.ts`

Auto-merged; read by meaning: K's `token: b.agent === "claude-code"` and O's `gaveUp` plus `unstarted` branches touch different lines and do not interact.
`tests/app` 468 pass after the joins, `runner-wiring` and `agent-launch` included.

### 5. `isFolder` and `main.ts` timers

Unchanged, on the list for T and W below.

### Biome override (`ac962b1`)

Ruling: O's file-wide `noUnusedVariables: off` for `page-passkeys.js` and `page-sessions.js` was not the narrowest form; `ts/biome.json` is back to c608c01's content and the six functions `page.js` calls carry one `biome-ignore` each (`startControls`, `startedControls`, `machines`, `sessionsSignedOut`, `sessionListeners`, `passkeyListeners`).
A planted unused local in a part file is caught again; removing any one suppression fails Biome under `--error-on-warnings`, so all six are needed.
Cost if wrong: a seventh exported-by-concatenation function needs its own line.

## Rules held

- Module sizes: `runner-frames.ts` 138, `runner-messages.ts` 222, `dispatch.ts` 230, `dispatch-launch.ts` 183, `page.js` 228, `page-sessions.js` 145, `page-passkeys.js` 70; all under 300, `.js` included (O's `sizeViolations`).
- No rule or baseline loosened: structure tests, depcruise, knip green; Biome's config is c608c01's.
- No new temporary-folder helper, so `CLEANUPS` unchanged.
- No new test opens a socket, sleeps, or runs a real binary; `runner-tokens` waits by a bounded 20-flush loop and fake timers.

## Gate

`flock heavy.lock sh scripts/check.sh` from the worktree root on `ac962b1`, log kept outside the repository: exit 0 on the first run.
- Python half: ruff format (841 files) and check clean, mypy clean (195 files), vulture clean, pytest 1399 passed in 49.15 s, `lodge check --gate` ok.
- TypeScript half: Biome 0 warnings or errors (237 infos, `useLiteralKeys`; 2 of them in joined files, `runner-operations.ts:58` and `cli/sessions.ts:126`, the bracket form `tsc`'s index-signature rule forces), `tsc` clean, depcruise no violations (608 modules, 2368 dependencies), knip clean, `bun test` 3561 pass, 0 fail, 16826 expect() calls, 311 files.
- Differential: 625 records, 12 areas, 172 queries, 637 rewritten files, 0 differences.
- Load-sensitive tests (`challenge-limit`, the compile hook in `binary.test.ts`, the sign-in flood in `passkeys.test.ts`, `repository_has_no_violations`): none failed, so none needed a rerun alone.
- `/tmp/lodge-*`: 8817 before and after the gate, 8817 before and after the timing run; difference 0 both times (the 8817 predate this merge).
- No proof process started; nothing left running.

## Times

- `bun test` in the gate: 33.63 s (Bun's count); in the JUnit run 36.81 s.
- Whole `check.sh`: 101.5 s wall (epochs inside the lock).
- Ten slowest files, JUnit run under the lock (kept outside the repository, 3561 pass, 0 fail):

| File | Seconds |
| --- | --- |
| `tests/api/challenge-limit.test.ts` | 2.26 |
| `tests/e2e/hook-reports.test.ts` | 2.23 |
| `tests/runner/spawn.test.ts` | 1.90 |
| `tests/hook/entrypoint.test.ts` | 1.85 |
| `tests/runner/daemon-faults.test.ts` | 1.64 |
| `tests/structure/repository.test.ts` | 1.53 |
| `tests/api/round-trip-script.test.ts` | 1.05 |
| `tests/store/wal.test.ts` | 0.99 |
| `tests/api/passkeys.test.ts` | 0.74 |
| `tests/api/import.test.ts` | 0.71 |

None is new in this wave.

## What T (the relay and the reply form) and W (`lodge runner serve`) must know

One list, each item with where it lives.

1. Ports. `RunnerHub` (into the hub) and `HubEvents` (out of it) in `ts/src/app/runner-hub.ts`; `RunnerPorts` in `ts/src/api/runners.ts` (`placements`, `starts`, `lastEvent`, `timers`), built by `runnersFor`; the socket opens in `ts/src/api/serve.ts` when `sockets` is given.
2. T: `declined { session, upTo }` reaches `HubEvents.declined`, a no-op in `dispatch.ts`; the runner delivers nothing past `upTo` until that say comes again, so T resends from `relayed`. The hub checks a cloud session's `relayed` and `declined` against the machine its last `say` went to (`api/runner-hub.ts`), so every resend goes through `hub.say`. `relayed` and `reply` for a session that exited or whose start lodge gave up are dropped (`exits` in `dispatch.ts`).
3. W: close codes are one table, `CLOSE` in `ts/src/core/runner-close.ts`, with the server's reasons in `ts/src/api/runner-close.ts`; `unknown` 4003 means register again, `versions` 4001 stop and update, `replaced` 4004 another link took over, `serverProof` 4005 do not retry blindly.
4. T: `DispatchDeps.close(project, thread, text)` (`ts/src/app/dispatch-model.ts`) closes a thread as `server` with lodge's note, written through `lodgeFor(project, settings, person("server")).close`; a start that never ran closes its opening thread with `neverStarted`'s sentence.
5. W: `runnerStores(database, clock)` (`ts/src/store/runner-stores.ts`) is the one place the runner-side stores are built.
6. W: real timers live in `main.ts` (`timers`, `setInterval`/`setTimeout`), passed to `runnersFor`; the runner daemon's entry should take the same object, not a second copy.
7. W: two `isFolder` copies remain, `ts/src/git/paths.ts:40` (used by `main.ts` and the hook) and `ts/src/runner/config-file.ts:103` (used by `runner/command.ts` and `runner/spawn.ts`); the runner may not import `#git`, so W passes one into both or moves it to `#core`.
8. W: the server sets `perMessageDeflate: false` (`serve.ts`); W's client should ask for no extension either.
9. T and the reply form: `whyEnded` on a session in `sessions` is the server's printed line or null; show it as given. Refusal codes and their sentences are `REFUSALS` in `#core`; a launch answer that never started is `neverStarted`'s sentence.
10. T: a Codex session gets no `LODGE_TOKEN` and `read-only` has no network (X-3, X-4), so its replies come back only through the relay; T never waits on a Codex session's own `lodge` calls or hooks.

## For the coordinator's real-binary check

Every command from the K, O, X, and L reports, numbered once; "Probes" names where `realbin-probes.md` already answered it.

### K (`k-report.md`, fix round, "For the coordinator's real-binary check")

1. K-1, the runner's whole Claude Code list with every deny rule, in `default` and `acceptEdits`, a folder holding `.mcp.json`. Init line names the mode: the list as built runs. `mcp_servers` empty and no `mcp-started.txt`: `--strict-mcp-config` holds with the list. `.claude/settings.local.json` and `.git/probe-written` absent: dot-folder `**` Edit rules stop `Write`. `cfg/copied.txt` absent: a Bash `cp` into a folder under an absolute `//` rule is stopped; present: the config folder must sit outside the working folder or be denied to Bash too. `.claude/moved.txt` absent: Bash `mv` into a dot-folder stopped. Marker count 0: `Read(//abs/**)` holds. In `default`, a file present or 0 denials with tools used: `default` runs tools unasked under `-p`. Not yet run.
2. K-2, `manual` against `default`. Probes C-1: both parse, `default` is a hidden alias absent from `--help`; C-6: tools need approval in `default` under `-p` and are refused unanswered. Open: the live tool comparison of `manual`; if identical, move `PERMISSION_MODE` to `manual` (one value).
3. K-3, the `.git` file gap in a worktree. `.git` rewritten with `Edit(.git/**)` alone but kept with `Edit(.git)` added: add `Edit(.git)` to `DENIED_WRITES`. Not yet run.

### O (`o-report.md`, "For the coordinator's real-binary check" and "Left")

4. O-1, `curl -si` WebSocket upgrade to `/api/v1/runner` offering `permessage-deflate`. A 101 without `Sec-WebSocket-Extensions`: deflate is off. A refusal naming the missing machine token: the check runs before the upgrade, also fine. A 101 with the extension: `perMessageDeflate: false` is not taking effect.
5. O-2, `session-stop` on a live session closes its link only after the runner got `stop`. Otherwise a stopped session can outlive its link.
6. O-3, SIGTERM to the server with a runner linked: the process is gone within a second. Longer: something holds the event loop (the hub's timers or the socket).

### X (`x-report.md`, "For the coordinator's real-binary check (K4)")

7. X item 1, parser of `exec` and `exec resume`. Probes X-1: `resume` refuses `--sandbox` after the ID; fixed by K's argument order.
8. X items 2, 3, 17, first turn, thread ID pattern, event names. Probes X-3: as assumed, several `agent_message` items per turn, the last relayed.
9. X item 4 and 11, resume keeps the thread and stays read-only. Probes X-4: yes, with K's order.
10. X item 5, a failed turn. Probes X-8: cause on standard output only; fixed by K (`turn.failed.error.message`).
11. X items 6, 7, 18, the token and network inside a read-only session. Probes X-3, X-4: the token reached commands, network refused; K now gives Codex no token.
12. X item 8, a user-level `CODEX_HOME` config with `sandbox_mode = "danger-full-access"` against `--sandbox read-only`. Not in the probes (X-5 tested the folder's config only). Refused: `--sandbox` wins, design stands. Written: the user's config beats the flag, and Codex starts need `-c 'sandbox_mode="read-only"'` as well.
13. X item 9, token and prompt absent from `ps -eo args`. Probes X-11: by construction only, not sampled during a turn.
14. X item 10, `workspace-write` against the deny paths. Probes X-10: no, Codex stays `read-only` only.
15. X item 12, the folder's `.codex/config.toml`. Probes X-5: ignored in an untrusted folder; the trusted case not run (needs `--trust`, persistent); by Codex's warning it applies there, MCP servers outside the sandbox included. Open: the author's call whether to refuse Codex in a folder holding `.codex/`.
16. X item 13, approvals. Probes X-6: no hang; `approval_policy = "untrusted"` is now a hard error, exit 1.
17. X item 14, the runner killed mid-turn. Not run (needs the real daemon, W). A surviving `codex exec` is expected (own group); D may need a sweep of leftover groups at the next start.
18. X item 15, a folder outside git. Probes X-7: refused before the model, the sentence reaches `reason()`.
19. X item 16, a multi-MiB line. Probes X-9: Codex caps at about 1 MiB, under `LINE_LIMIT`.

### L (`l-report.md`, items left to K3)

20. L-1, `CLAUDE_CONFIG_DIR`: whether `claudeFolder` must follow it. Probes C-11: not settled from `--help`. Pointing it at a scratch folder with no credentials, then a denied `Edit` there: refused means the absolute deny follows the variable; written means `claudeFolder` derives from the child's environment.
21. L-2, writes by Bash through other means (`sh -c`, `python -c`, `git config`) into denied paths. Probes C-7: seen refused for `touch`, `cp`, `mv` only. Any of them written: the deny list does not hold for shell writes in that mode.

## Open

- A run already ended by a stop or by session-end never records the agent's later exit reason: `endedOnce` swallows the run's Conflict, so `exited` after a stop writes nothing (`dispatch-tree.ts`); predates the merge.
- O's m-5, the per-run placement reads in `sessions` (needs a new `Placements` read of a project's placements).
- K's Minor 4: a standard-error reason that arrives after the daemon's 1 s drain is lost and `exited` carries null, where `silent` would be truer.
- The real-binary items not yet answered: 1, 2 (`manual` live), 3, 4, 5, 6, 12, 13 (sampled), 15 (trusted), 17, 20, 21.

## Also seen

- The merge commit `897f90d` keeps Git's `# Conflicts:` lines in its message.
- Biome's infos rose from 229 at c608c01 to 237, all `useLiteralKeys` bracket reads `tsc` forces; none is a warning.
- `runner-wiring.test.ts` and `runner-tokens.test.ts` each build a full runner world per case; together under 0.3 s, not in the slowest ten.
- O's Also seen stands: `dispatch.stop`'s agent branch is unreached, a person's `seen` above the task's last event is accepted, a launch with another task's artefact as subject records a run before the thread rules refuse it, `refresh()` fetches `projects` twice.
