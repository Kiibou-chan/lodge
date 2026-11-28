# Step 4 final review, runner side

Reviewer: Claude Opus 5.5 (final review, whole branch `server-runner` at 085104b against `origin/main` at 30e5cea).
Scope: `ts/src/runner`, `ts/src/cli` where it serves the runner, `ts/src/git/paths.ts`, the runner's frames and close codes in `ts/src/core`, the fake agents, and the runner's tests.
Method: read every runner file and the server's relay side it talks to (`app/relay.ts`, `api/runners.ts`, `api/runner-hub.ts`), the six merge reports' Open and Also seen sections, the slice reviews (`c1-review.md`, `c2-review.md`, `t-review.md`), the real-binary notes (`realbin-probes.md`), and the test times in a JUnit file kept outside the repository.
No probe was run: the one claim that most needs one (the nested deny rule) needs the real `claude`, which this review may not run, so it is marked unverified below.
Findings already raised and ruled in a slice review are not repeated; where this review judges one of them, it says so.

Status: complete.

## Findings

### Important

#### I1 · The write denies do not reach a nested folder, and `add-project` lets one mapped folder sit inside another

Where: `ts/src/runner/agent-claude.ts:13-19` (`DENIED_WRITES`: `.claude/**`, `.git/**`, `.lodge.toml`, `.codex/**`, `.mcp.json`) and `:53` (`Edit(<path>)` per entry); `ts/src/runner/command.ts:37-73` (`addProject`).
What happens: Claude Code reads a permission path in gitignore semantics, and a pattern with a slash in the middle, such as `.claude/**`, is anchored to the session's working folder.
So `Edit(.claude/**)` stops `./.claude/settings.json` but, by those semantics, not `./sub/.claude/settings.json`; the same holds for `.git/**` and `.codex/**`, while the slash-free `.lodge.toml` and `.mcp.json` match at any depth.
`addProject` checks only that the folder is absolute, normalised, a folder, and names this server and project; it does not compare it with the folders already mapped, so `/srv/example/repo` and `/srv/example/repo/sub` can both be mapped, to the same or to different projects.
Failure: a hostile brief (or a session misled by one) in `repo` writes `sub/.claude/settings.json` with a `SessionStart` hook under acceptEdits; the next lodge session the server starts in `repo/sub` runs that hook unattended (C-9 in `realbin-probes.md`: the folder's own hooks run in print mode without a trust prompt).
The same path plants `sub/.git/hooks/post-checkout` for her own next git command there, and `sub/.codex/config.toml` MCP servers for a Codex session she trusted there (X-5).
A single mapped folder holding a nested git checkout or submodule with its own `.claude/` is exposed in the same way to her own later work in it, though not to a later lodge session.
Not verified: the anchoring is read from the gitignore rules Claude Code documents for permission paths, and C-7 probed only top-level paths; whether the real binary also guards nested `.claude/` on its own is not known.
Smallest fix: add the `**/`-prefixed form of each slash-holding entry (`Edit(**/.claude/**)`, `Edit(**/.git/**)`, `Edit(**/.codex/**)`) beside the anchored ones, and add a K3-style real-binary probe that writes `sub/.claude/settings.json` and expects a refusal; in `addProject`, refuse a folder equal to, inside, or containing any folder already mapped (any project), comparing `realpath`s, and refuse one inside the runner's config folder.
Ruling: must fix before main, since it turns one hostile brief into code that runs unattended in a later session, which is the boundary the deny list exists to hold.

### Minor

#### M1 · A session's slot and folder are freed before its process group is gone

Where: `ts/src/runner/following.ts:64-68` (`sessions.remove(session)`, then `send exited`, then `await halt(entry)`).
What happens: after the main process exits and the 1 s drain, the session leaves the table and the server is told `exited` while group members may still run for up to the 10 s kill window.
Failure: the server starts the next session in the same folder at once (the folder is free in `pickFolder`), and a lingering member of the old group, say a backgrounded `npm test` or a hook, writes in it beside the new session, or the runner briefly runs `limit + 1` groups.
Smallest fix: `await halt(entry)` before `sessions.remove(session)` and the `exited` frame (the comment at `:67` already names the reason).
Ruling: may land, record.

#### M2 · Reply texts are not scrubbed for the machine token, while failure reasons are

Where: `ts/src/runner/local-agent.ts:89-96` (`TOKEN_SHAPED`, `failureText`, applied to standard-error reasons only).
What happens: a Codex session runs with the runner's whole environment and can read `$XDG_CONFIG_HOME/lodge/runner.json` (X-3 and X-4; the `//config/**` read deny is Claude-only), and a Claude session can echo `LODGE_TOKEN`; either reply goes to the thread unchanged.
Failure: a hostile brief asks the session to print the config file; the machine token `lodgem_…` lands in a thread every project member can read, and with it anyone can connect as her runner.
This is F-12 in the merge reports, known; this review judges it.
Smallest fix: run reply texts through the same scrub, with the exact `config.token` and the session token added to `TOKEN_SHAPED`.
Ruling: may land, record, as a known item; it becomes must fix once a project has a member other than her (not checked here: who can read a thread is the server side's question).

#### M3 · `add-project` tells her about Claude Code hooks only, and not that the running runner ignores the new folder

Where: `ts/src/runner/command.ts:72`; `ts/src/runner/serve.ts` reads the config once, at start.
What happens: the only warning is one fixed line; the code does nothing beyond printing it, which is right, but the line names neither what it found nor the other ways a folder runs code unattended.
Failure: she maps a folder whose `.claude/settings.json` holds a `PreToolUse` hook and an allow rule for `Bash(*)`, or whose `.codex/config.toml` she once trusted, and reads the generic line as boilerplate; separately, she maps a folder while `lodge runner serve` runs, starts a session for that project, and gets `busy` or a refusal with no hint that a restart is needed.
Smallest fix: read `.claude/settings.json`, `.claude/settings.local.json`, `.mcp.json`, and `.codex/config.toml` if present and print one line per hook event, allow rule, and MCP server found (names only, never values), plus "restart lodge runner serve for this to take effect".
Ruling: may land, record.

#### M4 · Closing the terminal ends the runner without stopping its sessions

Where: `ts/src/runner/serve.ts:14` (`SIGNALS = ["SIGINT", "SIGTERM"]`).
What happens: SIGHUP's default action kills the runner at once; the sessions run in their own groups (`detached: true`), so they keep running with no runner to stop them, report them, or bound them.
Failure: she starts `lodge runner serve` in a terminal and closes the window; each running Claude session goes on editing its folder unattended until it ends by itself, and the server marks it lost.
Smallest fix: add `SIGHUP` to `SIGNALS`.
Ruling: may land, record.

#### M5 · An over-bound say counts as junk, so a long backlog for one session closes the link in a loop

Where: `ts/src/runner/daemon.ts:147-149` (`taken === "over"` calls `drop`), `ts/src/runner/junk.ts:7` (`IN_A_ROW = 100`), `ts/src/runner/sessions.ts:11` (`WAITING_SAYS = 8`).
What happens: the server's `pass` sends every pending say of a placement at once; past the eighth, each is declined and also counted as a junk frame, and the hundredth in a row closes the link with `CLOSE.protocol`.
Failure: a local session with 108 or more queued messages (a stuck session and a chatty thread) makes the runner close its link; on reconnect `welcomed` resends the same backlog and the link closes again, so every session on the runner loses its link until the backlog shrinks.
Smallest fix: call `junk.good()` before the `declined` on the `over` path, since a well-formed say over a bound is not junk.
Ruling: may land, record.

#### M6 · `startIdOf` compares the ID with the raw prompt, but reads it from the cleaned line

Where: `ts/src/runner/cloud-forms.ts:33-36` (`prompt.includes(id)`), against `cloudIdOf` reading `plain(line)` at `:29`.
What happens: an ID the CLI echoes from the prompt is refused only if the prompt holds it byte for byte; one split by escape sequences or a soft break in the prompt passes `plain` on the output side and not the check.
Failure: a brief carrying `session_` plus an attacker's ID with an escape sequence inside makes the runner report the attacker's cloud session as the one it started, so her follow-ups go there.
Not verified: whether the server lets an escape sequence through into a cloud prompt was not checked.
Smallest fix: compare against `plain(prompt)` as well as `prompt`.
Ruling: may land, record; the cloud forms are opt-in and unverified anyway (see the judgements below).

## Judgements on the known open items

1. The client socket sets no maximum payload (`ts/src/runner/websocket-link.ts`): may land, record.
   Only the server she registered with can send a large frame, and the frame parse already bounds at FRAME_LIMIT 2 MiB after receipt; the cost is memory on her machine under a compromised server.
   Fix when touched: pass `maxPayload` equal to FRAME_LIMIT plus headroom.
2. FINAL close handling keys on the close code alone (`ts/src/runner/serve.ts:17`, `:116`): may land, record.
   A close is only seen after a TLS or loopback handshake with the server she registered, so only that server (or, over plain-http loopback, another local user able to bind the port while her server is down) can make the runner quit for good; the cost is a stopped runner, not a wrong action.
   The daemon's own `CLOSE.replaced` is unreachable under `serve`, since `serve` holds one link at a time.
3. A say declined while all 256 kept entries are busy is not recorded (`ts/src/runner/cloud-says.ts:129-130`): may land, record.
   It is reachable only when 256 cloud sessions each have a follow-up in flight or a decline kept, which the global bound of two running follow-ups makes a narrow window; the say is resent at the next trigger like any decline.
4. The systemd unit is undocumented: may land, record, but document it before the README tells her to run `serve` as a service.
   A unit with `Restart=on-failure` and no `RestartPreventExitStatus=1` restarts a runner that FINAL told to stop, and two such runners on one machine token replace each other for ever; the unit also needs `KillMode=control-group` so a stop reaches `setsid` escapees (Also seen).
5. The cloud forms are unverified against the real CLI: may land, record.
   `register` enables `claude-code` only, so cloud starts and follow-ups run only after she opts in by editing the config; the record should say they stay off until a real-binary probe passes.

## Verdict

Not ready for `main` until I1 is fixed: the write denies and `add-project` together leave a path from one hostile brief to a hook that runs unattended in a later session.
Everything else may land and be recorded: M1 to M6, the five known items as judged above, and the cloud-say decline that waits for the next trigger (c1 review I4, accepted in the c1 report as "resent at the next trigger").
Stop and lifetime hold for the group: every way a session ends reaches `haltAll` or `halt`, which sends SIGTERM to the group and SIGKILL after 10 s, and the "the group had SIGKILL" contract is right for group members; it does not cover a `setsid` child, which only a cgroup can (Also seen).
Reconnect writes nothing twice that the server does not de-duplicate by position, and the things written never (replies and `exited` while the link is down) are known and recorded.
Config and registration hold: 0600 in a 0700 folder, O_NOFOLLOW, uid and mode checks, the code read from standard input only, and an earlier config's projects kept.
Public-repository hygiene: only example paths (`/home/example`, `/srv/example`) and synthetic names appear; no personal data found.
Test time: one test over 1 s (Also seen); no needless real-time waits outside the process tests that need real processes.

## Also seen

- `setsid` escapees outlive a session stop and the runner, since `kill(-pgid)` does not reach a new session; the fix is a cgroup per session (`systemd-run --user --scope`) or, under the unit, `KillMode=control-group`; no probe was run for this.
- `ts/src/runner/cloud-start.ts:65` overwrites `running`, so a stuck earlier cloud start is not awaited by `:89`; it ends only at its own 75 s backstop.
- A cloud start answered after a reconnect becomes a cloud session the server never hears of (known in the c1 report).
- A hostile server can send follow-ups to any of her cloud session IDs it has seen; by design, recorded.
- `ts/src/runner/agent-codex.ts` sets no turn timeout, so a Codex session that hangs holds its slot until a stop.
- `agentEnv` (`ts/src/runner/local-agent.ts`) passes `CLAUDE_CODE_*` and the DBus variables through to every session; worth a deny-by-default list later.
- `ts/src/runner/start.ts` spawns the child before `sessions.add`; if `add` ever threw, the child would leak, though the serial start chain makes that unreachable today.
- Test time: `daemon-faults.test.ts` "no_session_token_is_reachable_once_the_session_started" takes 1.59 s (it takes a heap snapshot); `serve-stop.test.ts` (0.70 s and 0.37 s) polls `Bun.sleep(5)` against real processes, which it needs; `spawn.test.ts` totals 1.67 s over several tests.
- Not finished: the fake agents (`ts/tests/fixtures/fake-claude.ts`, `fake-codex.ts`, `children.ts`) and `spawn.test.ts` were not read line by line.

Counts: Critical 0, Important 1, Minor 6
