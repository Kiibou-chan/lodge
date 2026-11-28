# Step 4, wave 5: merge of slices W and T into `server-runner`

Model: Claude Opus 5.5 (integrator, merge judgement) for every step, no subagents.
Worktree `server-runner`, base ac962b1.
Order: `server-runner-w` 97172ae, then `server-runner-t` ceb84da.

## Commits on `server-runner` (first parent, oldest first)

1. `d680d2f` merge of W.
2. `8d9df99` merge of T.
3. `3b66cf2` join 1, the whole local path in one in-process test.
4. `8629df2` joins 2 and 3, a say while stopping, and `following.ts` split out of the daemon.
5. `5fe94ec` join 5, `mine` at the operation's layer.

Pushed head: `5fe94ec` on `origin/server-runner`.

## Conflicts and resolutions

- W: none; the merge was clean.
- T: none in Git's sense; `ts/src/main.ts` auto-merged.
  Read by meaning: W added `isFolder` and `timers` to the `runnerCommand` call, T replaced `runnersFor(...)` with `withRunners(options, {...runnerStores(database, clock), timers})`; both use the one `timers` object at `main.ts:51`, so there is one wiring and one real-timers home.
- `tsc --noEmit` clean on the merged tree before any join.

## Joins

### 1. The whole local path in one in-process test (`3b66cf2`)

- New `ts/tests/e2e/runner-relay.test.ts`, one test, `a_page_reply_reaches_the_running_agent_and_a_reply_written_while_the_link_was_down_goes_once_after_the_welcome`: the real `world()` (SQLite in memory, `withRunners`), the runner registered through `runnerCommand`, `serveRunner` dialling `linkPair`s into the real `runnerSocket` and hub, the fake claude, fake timers on both sides.
  Steps: launch, the agent's first reply in the thread; `page-reply` as ada, relayed as one `say`, answered in the thread; the server end of the link closes (1011), ada replies while the machine is offline (no `say` sent), serve redials after 1 s on its fake timers, and after the welcome that reply goes as exactly one `say` and is answered; the earlier reply is not sent again; the agent's standard input holds each text once; `session-stop`, the placement no longer live, SIGTERM, serve answers 0, every pid in the spawner's record dead, the machine token in no log.
  The agent's inputs are the prompt and the two says, so the thread's opening message is not relayed as a say.
- `ts/tests/e2e/served-runner.ts` (new) holds the setup both e2e tests share (register, config, socket, dial, launch, spawned pids, logs); W's `runner-in-process.test.ts` now uses it, so the setup is one implementation, and its assertions are unchanged.
- No behaviour changed, so no failing-first line; mutation check: `welcomed` wired to a no-op in `api/runners.ts` fails it with `error: never answered again`.
- 0.43 s alone; both e2e files together 0.62 s.

### 2. A say while the session or the runner stops (`8629df2`)

- Found: the daemon's `say` wrote to a session being stopped and then answered `relayed`.
  For Claude Code the write after `endInput` is logged and dropped (`spawn.ts` `write`), and Codex's `say` returns at once once stopping (`agent-codex.ts`), so the agent never saw the text while the server moved `relayed` past it.
  No child came of it: Claude Code's `say` spawns nothing, and Codex's checks `stopping` before it spawns a turn.
- Fix: `halt` marks the session `ending` before it stops the agent (`following.ts`), so `Sessions.take` answers `gone` and the daemon drops the say with `say for <session> dropped: the session is ending`, answering nothing.
  This covers a `say` after a `stop` frame (a resend racing a stop), a `say` during `stopAll` (serve stopping), and a `say` after a welcome that stops a session the server holds ended.
- Tests, each failing first:
  - `tests/runner/daemon-sessions.test.ts` `a_say_after_a_stop_frame_is_neither_written_nor_relayed`: `Expected length: 1 / Received length: 2` (the say written).
  - `tests/runner/daemon-sessions.test.ts` `a_say_while_stop_all_runs_is_neither_written_nor_relayed_and_stop_all_resolves`: the same line.
  - `tests/runner/serve-stop.test.ts` `a_say_during_shutdown_is_neither_written_nor_relayed_and_leaves_no_child` (the fake claude with a stubborn grandchild, SIGTERM, then a say over the link): `+ "relayed"` in the runner's frames; after the fix serve answers 0, SIGKILL reaches the group before serve answers, and neither the main process nor the grandchild is alive.
  - Mutation: removing the `ending` mark in `halt` fails all three.
- Server side, by reading: the relay's `pass` reads the placement and stops for one no longer live (`relay.ts` `pass`), every relay entry point is wrapped in `quietly` or `trigger`'s catch, `hub.say` answers false on a closed link, and `relayed` or `reply` for an exited session is dropped by `exits` in `dispatch.ts`; `relay.test.ts` `a_message_to_an_ended_session_is_not_sent` covers the ended placement.

### 3. Sizes, split by meaning (`8629df2`)

- `ts/src/runner/daemon.ts` was at 300 and join 2 needed lines in it, so following a session's process moved to `ts/src/runner/following.ts` (85 lines): `follow` (replies, the drain, `exited`, the wait for the group), `halt`, and `haltAll` (what `stopAll` waited for), with the set of followed sessions and `errorName`.
  The daemon keeps the link, the handshake, the frames, and the start chain; `stopAll` is `stopping = true` then `haltAll()`.
  `daemon.ts` is now 255 lines.
- `ts/src/api/runner-hub.ts` stays at 299 (not over the limit, untouched by the joins); its next addition needs a split first.
- No other file touched by either branch or the joins is over 283 lines.

### 4. Wiring in `main.ts`, `tests/api/world.ts`, `tests/e2e/server.ts`

- One wiring each, no change needed: `main.ts` builds `timers` once (line 51) and passes it to `runnerCommand` (W) and to `withRunners` (T); `world.ts` and `server.ts` call `withRunners` with `FakeTimers` (only T touched them; W's e2e uses `world()`).
- Not unified: `serve.ts` draws its random bytes with its own `crypto.getRandomValues` call, as `main.ts`'s `random` does (W's call 10); one line each, left as W's reviewer judged it.

### 5. `mine: true` at the operation's layer (`5fe94ec`)

- `tests/api/runner-operations.test.ts` `sessions_marks_a_session_on_a_machine_registered_to_%s_mine_%p`, for ada (`mine: true`) and bea (`mine: false`), the machine registered through `Accounts` before the runner connects.
- Passed at once (the behaviour is T's); mutations: every machine counted as the asker's fails the bea case, none counted fails the ada case.
- Registering a machine is now `register(id, who)` in `tests/api/runner-world.ts`, used by this test and by `page-reply.test.ts`'s `replyWorld`, which had the only other copy.

## What wave 6 (C1 cloud start and follow-up, C2 cloud identity and reports) must know

One list, each item with where it lives.

1. A real runner has no cloud agent yet: `serveRunner` builds the daemon with `cloud: null` (`ts/src/runner/serve.ts`), so `lodge runner serve` refuses every cloud start `agent-off`; C1 wires its `CloudAgent` there, through `RunnerIo` (`ts/src/runner/io.ts`) if it needs anything from `main.ts`.
2. Cloud follow-ups reach the daemon and are dropped with no answer (`daemon.ts` `say`, "no cloud follow-ups here"), so `relayed` never moves for a cloud session and every welcome resends all of its owner's messages (`relay.ts` `resend` takes every live cloud placement of the machine's person). C1 must answer each cloud `say` with `relayed` or `declined`, as the local path does.
3. Routing (`relay.ts` `route`): a cloud say goes through the starting machine when it is online with `cloud`, else any online machine of the owner's with `cloud`; the hub accepts `relayed` and `declined` for it only from the machine of its last say (`api/runner-hub.ts`, the `says` map), so a moved route sends again at the next trigger.
4. The relay's owner is the person of the machine the session was placed on (`machinePerson` in `api/runners.ts`), and that person must be one of the project's `people` (its owners), or nothing is relayed and `page-reply` answers not-found (T's I1).
5. Triggers: a publish in the session's thread (`Lodge.notifying`, every lodge from `withRunners`' `lodgeFor`), a `started` answer (`restart`), a welcome (`HubEvents.welcomed`, run beside the link's frame queue), and every `reply` frame (`relay.answered`); `declined` only resets the chain to `relayed`. Chains live in memory: a server restart sends again from `relayed` at the next welcome.
6. On the runner, `ts/src/runner/following.ts` owns a local session's process: `follow`, `halt` (marks the session ending, so a later say is dropped unanswered), and `haltAll` (what `stopAll` waits for). Cloud starts stay in `cloud-start.ts`; `stopAll` does not wait for them.
7. Sizes: `ts/src/api/runner-hub.ts` is at 299 lines, so any change there needs a split by meaning first; `daemon.ts` is at 255.
8. `sessions` gives each session `thread` and `mine`; the page shows the reply form under a session only when it is `live` and `mine`, cloud sessions included, so C1's follow-ups are reachable from the page once the runner answers them.
9. `ts/tests/e2e/served-runner.ts` is the in-process harness for the whole local path (real hub, socket, daemon, serve, fake claude, fake timers both sides, every frame the server sent in `toRunner`); a cloud end-to-end test belongs beside `runner-relay.test.ts` and should use it rather than a second setup.
10. Serve's exit codes are 0 after a signal, 1 after a final close (4001, 4003, 4004, 4005), and 2 without a config; the systemd unit, when documented, needs `RestartPreventExitStatus=1 2` (W's reviewer).
11. Printers: why a session ended is `endReasonLine` and refusals are `REFUSALS` (`core/runner-frames.ts`); a start that never ran is `neverStarted`. C2's reports should print through these, not a second wording.
12. `relay.ts` reads every work thread and the whole tree on each pass (T's m5); C1's follow-ups add passes, so a single-thread store read may become worth its cost there.

## Gate

Command, under the heavy lock, one job at a time: `flock heavy.lock sh scripts/check.sh` on head `5fe94ec`, log kept outside the repository.

- Exit 0.
- Python half: ruff format (841 files already formatted) and ruff check clean, mypy "no issues found in 195 source files", pytest 1399 passed in 49.39 s.
- TypeScript half: Biome 607 files with 0 warnings and 237 infos (none of the 20 printed in a file the joins added or changed), `tsc` clean, depcruise "no dependency violations found (625 modules, 2466 dependencies cruised)", knip clean, `bun test` 3634 pass, 0 fail, 17064 `expect()` calls across 319 files.
- Differential: 625 records, 0 problems, 0 differences; its own bun test 1 pass.
- Load-sensitive tests (`challenge-limit`, the compile hook in `binary.test.ts`, the passkeys sign-in flood, `repository_has_no_violations`): all passed inside the gate, so no rerun was needed; they passed again in the timing run below (JUnit `failures="0"`).
- `/tmp/lodge-*`: 8817 before the gate, 8817 after, difference 0; 8817 before and after the timing run too.
- No rule, baseline, or knip entry loosened; no test sleeps, runs the real `claude` or `codex`, or reaches the network; the new e2e tests use `linkPair`s, so W's loopback test is still the only real socket.

## Times

- `check.sh`: 105.3 s wall (epochs in the log, 1795884629.80 to 1795884735.12).
- `bun test` inside the gate: 37.02 s as Bun reports it; a separate run under the lock with the JUnit reporter: 37.07 s wall, 37.01 s reported.

Ten slowest test files, from that JUnit run (kept outside the repository), seconds:

| File | s |
| --- | --- |
| `tests/e2e/hook-reports.test.ts` | 2.26 |
| `tests/api/challenge-limit.test.ts` | 2.20 |
| `tests/runner/serve-stop.test.ts` | 1.98 |
| `tests/hook/entrypoint.test.ts` | 1.91 |
| `tests/runner/spawn.test.ts` | 1.88 |
| `tests/runner/daemon-faults.test.ts` | 1.58 |
| `tests/structure/repository.test.ts` | 1.41 |
| `tests/api/round-trip-script.test.ts` | 1.06 |
| `tests/store/wal.test.ts` | 0.93 |
| `tests/api/passkeys.test.ts` | 0.82 |

The two new e2e files are not among them (0.62 s together, measured alone).

## Hand check

For scratch folders only; none of these commands were run with the real agents.
Steps 1 to 3 (setup, the scratch session, `server serve` on loopback, `project-create`, `task-new`, `machine-code` through curl) were run once from source in a scratch folder: all answered `result`, and serve answered 0 to SIGTERM.

A person session comes only from a passkey: `startSession` has its only callers in `ts/src/api/passkeys.ts:160,191`, so the code has no browser-free sign-in.
Route A is the page: open `http://localhost:8787`, enter the setup code, register a passkey, then use the page for steps 4 to 7.
Route B, scratch only, writes a session row straight into the scratch database with the store's own `startSession`, and curl carries the cookie; it never touches a real server's data.

Run from the root of a lodge checkout at `server-runner`.

```sh
# 0. Scratch folder and binary; the prefix keeps it out of the /tmp/lodge-* leak count.
d=$(mktemp -d /tmp/hand-lodge.XXXX)
(cd ts && bun build --compile src/main.ts --outfile "$d/lodge")
export PATH="$d:$PATH"   # sessions call `lodge` through their hooks

# 1. Server set up for ada (prints a one-time setup code for route A).
lodge server setup --data "$d/lodge.db" --origin http://localhost:8787 --person ada

# 2. Route B only: a person session for curl, written before serve starts.
s=$(head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=')
cat > ts/hand-session.ts <<'EOF'
import { SqliteAccounts, openDatabase } from "#store";
const [data, secret] = process.argv.slice(2);
const clock = { now: () => ({ epochMs: Date.now(), offsetMinutes: 0 }), sleep: async () => {} };
const accounts = new SqliteAccounts(await openDatabase(data), clock);
const hash = new Bun.CryptoHasher("sha256").update(secret).digest("hex");
await accounts.startSession(hash, new Date(Date.now() + 86_400_000).toISOString());
EOF
(cd ts && bun ./hand-session.ts "$d/lodge.db" "$s"); rm ts/hand-session.ts

# 3. Serve on loopback (host defaults to 127.0.0.1), bounded.
timeout 2h systemd-run --user --scope -p MemoryMax=2G "$d/lodge" server serve --data "$d/lodge.db" --port 8787 > "$d/server.log" 2>&1 &
server=$!
api() { curl -s -X POST "http://localhost:8787/api/v1/$1" -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:8787' -H "Cookie: lodge_session=$s" --data "$2"; echo; }
api project-create '{"project":"work","settings":{}}'
task=$(api task-new '{"project":"work","title":"Add a greeting line to README","assignee":"ada"}' | jq -r .result.id)
code=$(api machine-code '{"label":"scratch"}' | jq -r .result.code)

# 4. Runner: register, a work folder, the project mapped; codex added by hand (claude is found on PATH).
#    HOME stays the real one, so each agent finds its own sign-in; only the runner's config is scratch.
export XDG_CONFIG_HOME="$d/xdg"
printf '%s\n' "$code" | lodge runner register http://localhost:8787
mkdir "$d/work" && git -C "$d/work" init -q
printf '[server]\nurl = "http://localhost:8787"\nproject = "work"\n' > "$d/work/.lodge.toml"
lodge runner add-project work "$d/work"
(umask 077; jq --arg c "$(command -v codex)" '.agents.codex = {executable: [$c], mode: "read-only"}' \
  "$d/xdg/lodge/runner.json" > "$d/runner.json") && mv "$d/runner.json" "$d/xdg/lodge/runner.json"
timeout 2h systemd-run --user --scope -p MemoryMax=2G "$d/lodge" runner serve > "$d/runner.log" 2>&1 &
runner=$!
api machines-online '{}'   # the machine, with claude-code and codex

# 5. Launch with the real claude, reply, read the thread, stop. Then the same with "agent":"codex".
seen=$(api launch-read "{\"project\":\"work\",\"task\":\"$task\"}" | jq .result.seen)
api session-launch "{\"project\":\"work\",\"task\":\"$task\",\"agent\":\"claude-code\",\"subject\":null,\"seen\":$seen}"
api sessions '{"project":"work"}' | jq '.result.sessions[0]'   # live: true, mine: true
session=$(api sessions '{"project":"work"}' | jq -r '.result.sessions[0].session')
thread=$(api sessions '{"project":"work"}' | jq -r '.result.sessions[0].thread')
api page-reply "{\"project\":\"work\",\"thread\":\"$thread\",\"text\":\"Please keep it to one line.\"}"
api thread "{\"project\":\"work\",\"ref\":\"$thread\"}" | jq .   # the reply, then the agent's answer
api session-stop "{\"project\":\"work\",\"session\":\"$session\"}"

# 6. Stop: serve answers 0 to SIGTERM and ends every session's group first.
kill -TERM "$runner"; wait "$runner"; echo "runner $?"
kill -TERM "$server"; wait "$server"; echo "server $?"
grep -c "$(jq -r .token "$d/xdg/lodge/runner.json")" "$d/runner.log" "$d/server.log"   # 0 and 0
```

What to look for: the reply appears in the thread once and the agent's answer after it; `sessions` shows the session `live: false` with a `whyEnded` line after the stop; no `claude` or `codex` process is left (`pgrep -x claude`, `pgrep -x codex`).
To see the relay across a dropped link, kill the runner between two replies, reply once while it is down, start it again: that reply goes once after the welcome.
On the page (route A), the reply form shows under a session only when it is live and on one of ada's machines.

## Open

1. T's m5 is not fixed: every relay pass reads every work thread and the whole tree (`ts/src/app/relay.ts`), wave 6 item 12.
2. Cloud follow-ups are dropped unanswered on the runner until C1 (wave 6 item 2), so a cloud session's messages are resent at every welcome.
3. `ts/src/api/runner-hub.ts` is at 299 lines; its next change needs a split first.
4. `serve.ts` draws its random bytes with its own `crypto.getRandomValues` line beside `main.ts`'s `random` (one line each, left as W's reviewer judged it).
5. The systemd unit for `lodge runner serve` is not documented; it needs `RestartPreventExitStatus=1 2`.
6. `cloud-start.ts`'s starts are not awaited by `stopAll`; C1 decides whether a stopping runner waits for them.

## Also seen

Reviewer findings of W and T that neither branch fixed, recorded so they are not lost:

- The relay's chain map evicts at 4096 chains (T's reviewer).
- `published` runs before the store's commit (T's reviewer).
- The page's reply form has no guard against a double submit (T's reviewer).
- `FINAL` close handling on the runner keys by close code alone (W's reviewer).
- The serve tests' `process` signal listeners (W's reviewer).
- The client socket sets no maximum payload (W's reviewer).
- Biome reports 237 infos across the tree (the 20 it prints are all `useLiteralKeys`); they do not fail `--error-on-warnings`.
