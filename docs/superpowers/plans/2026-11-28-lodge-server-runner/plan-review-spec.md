# Review of `plan-step4-draft.md`: specification fit and threat sketch

Reviewer: Opus 5.5, read-only, 2026-11-28.
Read: the draft (730 lines), `step2` with calls 9 to 17, `lodge spec` areas Purpose, Constraints, The model, Storage, and Sessions and artefacts, d-1zmfdr, d-kt4jkq, d-wc9wt2, the frozen server design, `feas`, `cloud`, and `ts/src/app/threads.ts`, `held.ts`, `api/auth.ts`, `api/tokens.ts` at `server-tasks` 9a61ef0.
Nothing was run that writes; no `claude` or `codex` was run, so every statement below about Claude Code's or Codex's own behaviour is marked "verify" where it is my recollection, not a probe.
Includes the coordinator's message of 2026-11-28 (F-4 yes, F-5 and call 7 overturned: sessions may start sessions under rules).

Counts: Blocking 3, Important 11 (R1, I1 to I10), Minor 7.

## Blocking

### B1 · Argument injection: the cloud brief and follow-up text become flags of `claude`

Slices C1, P. Handles: plan calls 12, 19, 23 (lines 118-119, 144-147, 160); C1 line 702 (`[...executable, "--cloud", brief]`, `[...executable, "-p", text, "--cloud", cloud, ...]`); section 5 line 254 ("Nothing in a frame chooses ... an argument, a flag").
What is wrong: `-p` is a boolean flag and the prompt is a positional, and `--cloud` takes an optional value (`--cloud [description|session_id|url]`, `cloud:290`).
An array element that starts with `-` is parsed as an option, so a brief or follow-up of `--settings={"hooks":{"SessionStart":[...]}}` (one element) reaches `claude` as a settings override whose hook is a shell command, and a bare `--cloud` "is treated as absent" (`cloud:39`), so the PTY runs a local interactive `claude` in her folder with that hook.
That is command execution on her machine with no permission mode involved, chosen by whoever writes the text: a compromised server always, and the brief's author or a relayed message's author otherwise.
"No shell" does not stop it; the argv is still interpreted by `claude`'s own parser.
Fix: (a) P refuses a cloud brief and a follow-up text that is empty or whose first non-space character is `-`, or the runner always prefixes them with a fixed lodge line (also the place for the session ID, see I6); (b) pass the brief as one element `--cloud=<prompt>` and the follow-up after an end-of-options `--` (`[exe, "-p", "--cloud", id, "--output-format", "json", "--", text]`), both forms confirmed by K5 before C1 merges; (c) every argv element not from the runner's config (cloud ID, Codex thread ID) is checked against an anchored pattern (`^session_[A-Za-z0-9]+$`; `CLOUD_ID` at line 696 is unanchored); (d) a P test and a C1 test with a leading `-` text that the fake records as refused or as a positional.
Section 5's bound on a compromised server (line 274, "no bypass flag ever") is false until this is fixed.

### B2 · The relay turns agent-written thread text into user messages of a local session with her permissions

Slice T, H1; with the author's new rule (sessions start sessions) this is the main lateral route. Handles: T line 673 ("A person's message ..., or an answer to the session's question, goes to the runner"); S2-8 line 70; `step2` slice E line 126 ("`lodge session messages` answers the replies to the session's questions"), call 10 (a session token "acts as an agent of its project for records and record threads"); `threads.ts:183-184` (an agent writing as a person is held, not published); s-d9v0m2 ("rests on sign-in and session tokens").
What is wrong: "an answer to the session's question" is, in step 2, any reply in that thread, by any agent of the project.
The cloud environment's project token is shared by every cloud session of the environment (s-7vpsy0), and every session token of the project can write record and thread replies, so a cloud session on Anthropic's VM, or any other session, can reply to a local session's question and have the runner write that text as a user turn into `claude` on her laptop.
The trigger point is left to the preflight ("one call; the file is named by the coordinator's preflight", line 661); if it is placed where a reply is recorded, it may also fire on a held draft (`holdMessage`, `threads.ts:85`) before she approves it.
Fix: one predicate, stated in T and tested: relay a message only when it is published (not held) and its writer is a person of the project who is the session's owner; an approved held message is relayed at approval (the `approves` path of `writeMessage`, `held.ts:27-38`), never at hold.
Hook the relay on the publish path of `writeMessage` only.
Tests: an agent reply in the session's question thread is not relayed; a held `--by <person>` draft is not relayed until approved; an approved one is relayed once.
If agent-to-session messages are wanted for coordination (the author's "task-coordinators may start ... sessions"), they go through the start-rule model of R1 below, by role and with the target named, never through the person channel.

### B3 · No way for the person to write the message the relay carries

Slices T, H2, M (the page). Handles: plan line 7 ("the minimal page's two small forms"); `step2` call 16 ("from the page nothing is typed in this plan ... a person answers through an agent's `lodge reply` in their words, held"); s-25m983 ("allowing a mock to be worked on from a phone"); K3 line 304 ("one message from her in the thread reaches the session").
What is wrong: in step 4 the only person-written thread message is an agent's held draft she approves; there is no person credential for the command (`step2` line 140) and no reply form on the page.
So the relay's person-to-session direction, the reason for s-25m983 and d-wc9wt2, has no input except an agent typing for her, which is also the route B2 must constrain.
K3's step cannot be performed as written.
Fix: add a third small form on the minimal page, person-only by cookie (d-kt4jkq), "reply in a session's thread" (thread ID, text), writing a person message with `where: "lodge page"`; T's e2e test drives it.
Alternative, if the page must stay at two forms: state that the relay input in step 4 is an approved held message, and rewrite K3 to that path.

## Important

### R1 · The author's new ruling: sessions may start sessions; the plan has no rule model and its threat sketch rests on call 7

Slices H1, H2, D (log), section 5, calls 7 and 9, F-5. Handles: call 7 lines 102-105, section 5 line 269 ("it cannot start sessions (call 7)"), call 20 lines 149-152 (a cloud session's ID is attribution only), the author's words of 2026-11-28 relayed by the coordinator.
What is wrong: call 7 is the only line that keeps agent-written text from causing a process start on her machine; with it gone, the threat sketch's bound on "a session that misbehaves" and on the shared cloud token disappears.
Smallest sound model (recommended):
- **Who may start.** The person, anything. A session, only by its own session token (per-session identity, `step2` call 10). A project token never starts a session, so neither a cloud session (call 20: its session ID is a claim anyone with the environment token can make) nor any other holder of a project token can start a process on her machine.
  If cloud sessions should start sessions later, they need a per-session secret first (call 20's own "cost if wrong").
- **What may be started.** A per-project table, edited by the person only (person-only operations `start-rules`, `start-rule-set`, cookie and origin as d-kt4jkq), mapping the starting session's role to the roles it may start, each with the agent kinds allowed (`claude-code`, `codex`, `cloud`) and a mode `auto` or `ask`; `ask` turns the start into a `start` waiting item for the person (the kind S2-7 already adds).
  Empty table: sessions start nothing (the old call 7 as the default).
  A session's role is fixed at its launch, recorded on the session and its token, and named by the starter from the rule; nothing else of the starter's widens it.
- **On what.** Only the starter's own task or a child it created under it (`ownTask`, `step2` call 11), assigned to the runner's person (call 8 unchanged).
- **Bounds so an injected session cannot fan out.** Each started session records `parent` and `root` (the person-started session or the person); depth at most 2 below the person's start; at most 4 live and 10 started sessions per root; the machine's own limit (call 25) stays the runner's and the runner refuses past it (`limit`); a start by a session is never retried automatically and never auto-starts on reconnect (call 9).
  Rules are monotone: a role may only start roles whose own rule entries are a subset of its own, checked when the person saves the table, so delegation cannot widen.
- **What the starter can never choose.** Executable, arguments, folder, permission mode or sandbox, environment, and machine outside the assignee's: the launch request has no such fields (call 12, section 5), and a test sends each as an extra field and gets "unknown field".
- **Stopping.** `session-stop` on a session stops its descendants (the tree by `root`/`parent`); revoking or ending a session refuses its pending starts.
- **Seen.** Every start by a session is one log line on the runner naming the starter (call 24) and an event on the server with starter, rule, depth, and root.
Slices that change: H1 (`dispatch` takes the starter, checks rule, task, depth, and counts; `Placement` gains `role`, `parent`, `root`, `depth`), H2 (an agent operation `session-launch` for session tokens beside the person one, refusing project tokens; the two person-only rule operations; the page lists and edits the table), a new slice in wave 2 or folded into H1 for `app/start-rules.ts` with its migration and rebuild, D (log line names the starter), section 5 and calls 7 and 9 rewritten, F-5 replaced by the rule model as the author's call recorded with `lodge add`.
The spec has no entry for who may start what; the coordinator records one (author's words above as quote) before H1's brief, and s-r2k5t2's "automatically started" now covers session starts in step 4.

### I1 · F-3 does not hold for Codex: the slice passes no sandbox or approval flag

Slice X, R. Handles: F-3 line 187 ("Codex's workspace sandbox"); X line 653 (`codex exec --json -`, no mode); L line 493 (allow-list `default`, `acceptEdits` only).
What is wrong: X never uses `LocalStart.mode`, so Codex runs with whatever `~/.codex/config.toml` says, which may be full access with no approvals (verify: I recall `sandbox_mode` and `approval_policy` live there).
Fix: `CODEX_ARGS` always carries an explicit sandbox from a Codex allow-list (`read-only`, `workspace-write`; never `danger-full-access`, never the bypass flag), K4 confirms the flag names, R's `parseConfig` has a per-agent allow-list, and X's test checks the sandbox element is present.

### I2 · The effective permissions are not fixed by the mode: a session can widen the next one through settings and hook files

Slices L, X, F-3. Handles: F-3 lines 185-188; call 13; section 5 line 273 ("with the permissions her local config gives").
What is wrong: the runner runs in her checkout, whose `.claude/settings.json`, `.claude/settings.local.json`, `.claude/commands/`, `.lodge.toml`, `.git/hooks/`, and `.codex/` are files a session with `acceptEdits` (or a Bash allow rule) can write.
A hook there is a shell command, so one injected session with edit rights makes every later session, and her own next interactive `claude` there, run a command of the attacker's choosing; the server then has chosen the permissions after all, one session removed.
Cloud sessions push branches to the same GitHub repository, so a pull is a second route.
F-3's cost if wrong ("sessions that stop on the first refused tool") omits this.
Fix: the runner passes fixed deny rules on every local start (`--disallowedTools` for Edit and Write on `.claude/**`, `.git/**`, `.lodge.toml`, `.codex/**`; verify the flag form in K3, and whether Claude Code already protects these paths), and F-3's text says `acceptEdits` is close to command execution unless those paths are denied.

### I3 · F-6 for local starts: print mode probably shows no trust prompt, so the check cannot fire

Slices D, L, R; F-6. Handles: F-6 lines 196-199 ("for cloud and local starts alike"); feas:12; call 19.
What is wrong: I recall that `claude -p` skips the workspace trust dialog (verify in K3); then a local start in a folder never trusted runs the folder's hooks and MCP servers with no question for the runner to refuse.
Fix: make `lodge runner add-project` the trust act, its output saying that sessions started there run the folder's Claude Code settings and hooks unattended; keep the PTY detection for cloud; K3 records whether `-p` asks.

### I4 · Frames from a runner are not checked against the machine they come from

Slice H2, T. Handles: H2 line 617; section 5 lines 218-219; P's `FromRunner` (lines 372-379).
What is wrong: nothing says that `started`, `reply`, `relayed`, or `exited` must name a session placed on the sending machine, or that `started` must answer a pending `start`; a stolen machine token, or a buggy runner, then posts thread messages as any session of the person, marks relay positions, or ends sessions on other machines.
Fix: the hub drops (and logs by type) any frame whose session is not placed on, or pending for, that machine; `relayed.upTo` must be at most the last position sent and never decrease; tests for each.

### I5 · Cloud sessions are ended by the mechanisms built for local ones

Slices C1, D, H1. Handles: call 16 lines 133-136; D line 644 (`exited` when the process ends); `lost` line 581; feas:2 (`claude --cloud` exits 0 in about 6 seconds).
What is wrong: the cloud start process exits within seconds by design, so D's `exited` ends the session at once, and every reconnect's `hello` omits it, so `lost` ends it again; follow-ups and C2's mapping then find an ended session (C2 line 717 accepts only live placements).
Fix: for `cloud`, process exit after `started` is not session end, `hello`'s `live` covers local sessions only and `lost` ignores cloud placements; a cloud session ends by the person's `session-stop` (lodge side only; the cloud has no stop, feas:6), and the page says the cloud session keeps running.

### I6 · Cloud follow-ups after a runner restart, and the session ID in the prompt, are not built

Slices C1, P, C2. Handles: s-51ab7j ("the session ID lodge gives it in its prompt"); call 23 line 161 ("through a runner of the person"); P's `say` frame (line 369) has no cloud ID; call 20.
What is wrong: (a) nothing adds the lodge session ID to the cloud prompt: the start frame's `brief` is slice D's per-task text, and `startCloud` passes it unchanged, so the cloud session cannot carry the ID call 20 checks; (b) a runner other than the starter, or the starter after a restart, does not know the cloud ID, since `say` does not carry it and the runner keeps no file but its config.
Fix: the runner builds the cloud prompt as a fixed lodge line (session ID, task ID, "report with `lodge session …` naming this session") followed by the brief, which also gives B1's safe first character; `say` for a cloud session carries `cloud`, validated by the anchored pattern of B1.

### I7 · A start that the server counts as lost leaves an agent running unattended

Slices D, H2. Handles: call 10 line 113 (socket drops before `started` → server ends the session); call 16; H2 line 617.
What is wrong: the runner may already have spawned the agent; the token is revoked but the process keeps working in her folder with her permissions, and `session-stop` no longer reaches it because the session is ended.
Fix: `welcome` carries the server's list of sessions it holds live on that machine, and the runner stops every local child not in it; test: drop the link after spawn and before `started`, reconnect, child stopped.

### I8 · Loopback `http://` lets another local user impersonate the server and start agents

Slices R, W, D; section 5 "Mutual authentication". Handles: lines 224-225; call 2 (the runner on the server's machine is the production case of "on the server"); d-1zmfdr.
What is wrong: when the server is down, another user of the machine can bind its loopback port, receive the machine token from the `Authorization` header, and send `start` frames; for the command (d-1zmfdr) such an impostor only gets a token, here it drives agents under her sign-in.
Fix, smallest: the runner never sends the token itself; it sends a nonce, the server answers with an HMAC over the nonce keyed by the stored SHA-256 of the machine token, and the runner answers the server's nonce the same way; the hub accepts only then, and the runner refuses a server that cannot prove the hash.
This also covers a token leaked from a proxy's header log.
Cost: one `core` function and two frames; the header of call 5 goes.

### I9 · Agent-written content reaches a session's first message unseen

Slices H1, H2. Handles: S2-5 (the brief carries task text, threads, artefact names); `step2` slice A (agents create and edit tasks); call 7 (now overturned).
What is wrong: the brief is assembled at dispatch from text any project token can write, including the shared cloud token; with starts by sessions (R1) a session also writes the task text of the child it starts.
The person's click, or a rule, starts the session on whatever the brief is at that moment, not on what she read.
Fix: `session-launch` from the person carries the task's last event sequence she saw, and dispatch refuses with "the task changed; read it again" when later events exist; the brief labels agent-written text with its writer, as reads already do for reported state (s-jqh7hf).

### I10 · C2 sends every manual session's last message to the server

Slice C2. Handles: C2 line 708 ("a report without `LODGE_SESSION` carries `claudeSession` and the last assistant message"); s-68vtrb (a manually started session "only reports to lodge"); s-a62w0p.
What is wrong: every interactive session of hers in a folder with the lodge hook and a project token, and no `LODGE_SESSION`, ships its last assistant message on each stop; the server drops it (line 717), but it crosses the network, and a compromised server keeps it.
Fix: the hook adds the message only when it is in a cloud session (an environment marker the cloud sets; verify which in K5) and the brief's fixed lodge line of I6 names it; otherwise the report carries usage only.

## Minor

- **N1 · Cloud brief in the process list (call 19).** s-4w05xp covers secrets; the brief holds project text, readable by other users for about 6 seconds. The pointer prompt of call 19's cost line (fixed lodge text with session and task ID, the session running `lodge brief`) removes the leak, the 100 KiB limit, and B1's surface at once, since C2 already needs the cloud session to reach lodge; it departs from s-myvb3j's literal `"<brief>"`, so it is the author's call. Slice C1.
- **N2 · Relay is at least once, not "never repeats" (call 14).** A `say` delivered before the link drops is sent again after reconnect; the daemon drops a `say` whose `upTo` is not above the last it delivered for that session. Slices T, D.
- **N3 · Process group.** SIGTERM "to the process group" (call 16) needs the child in its own group, or the runner kills itself; L's `bunSpawner` spawns detached or with `setsid`, and K3 checks `ps` shows no `claude` after stop. Slice L.
- **N4 · Config file writing (call 25, R).** The temporary file is created with mode 0600 at open, not chmod after writing; `readConfig` also refuses a file not owned by the runner's user; the folder `~/.config/lodge` is created 0700. Slice R.
- **N5 · `register` follows redirects.** `fetch` follows a 307 with the body; `register` uses `redirect: "error"`. Slice R.
- **N6 · s-xe5bmq places the setup text on the page in step 4.** The plan defers the page to step 3 and prints it from `lodge runner cloud-setup`; the minimal page's Machines section can carry the same text. Slice C2.
- **N7 · A stolen machine token can end every session on that machine** by `hello` with `live: []` (call 16). Accepted as denial of service only once I4 and I7 hold; record it in section 5.

## Each attacker, and what stops them (after the fixes above)

| Attacker | Can make the runner start, read, or write | Line that stops them |
|---|---|---|
| Internet, no credentials | nothing; `/api/v1/runner` answers 401 before any frame, `machine-register` needs a 100-bit code, rate limited | call 5, M; no finding |
| Stolen agent or project token | today: user turns into a local session through question replies (B2); after R1, starts if it were allowed to | B2's predicate; R1: project tokens never start |
| Stolen session token | its own task's records; after R1, starts within its role's rule and bounds | S2-3; R1 bounds |
| Stolen machine token | receives her briefs and session tokens, kicks the real runner, posts as sessions (I4), ends sessions (N7); starts nothing on the real machine | calls 4, 5; I4 |
| Compromised server | any `say` or `start` the config allows: prompt injection by design; today also command execution through argv (B1) | B1; F-3 with I1, I2; I8 (proves the server); call 24 log |
| Malicious brief, task text, artefact, or thread message | first message of a session (I9); argv flags (B1); relayed user turns (B2); persistence through settings files (I2) | B1, B2, I2, I9 |
| Another local user | cloud brief in `/proc/*/cmdline` (N1); impersonates a loopback server (I8); environment and config unreadable (0400, 0600) | N1, I8, call 25 |

## F-1 to F-8

- **F-1** take. Cost honest.
- **F-2** take; also confine `new WebSocket` in `runner` to `websocket-link.ts`, as the spawn and file rights are confined.
- **F-3** take with changes: per-agent allow-lists in the config (Claude Code `default`, `acceptEdits`; Codex `read-only`, `workspace-write`), the mode or sandbox always passed so her settings' default cannot widen it, fixed deny rules for settings and hook paths (I2), and the cost if wrong rewritten: `acceptEdits` without those denies is near command execution. "The server cannot choose a mode" holds only after B1 and I1.
- **F-4** ruled yes by the author. Record that `cloud:251` says "verify with Anthropic before relying on it" and that was not done; the honest cost if wrong is enforcement on her account "without prior notice" (`cloud:248`), not only turning the runner off.
- **F-5** overturned by the author; replace with R1's rule model, recorded with `lodge add` as her decision.
- **F-6** take for cloud; for local, replace with `add-project` as the trust act (I3), since `-p` likely asks nothing.
- **F-7** take, with N4; the machine token's reach is smaller than the plan says once I8 removes it from the wire.
- **F-8** take both. Cost honest.

## K1 to K6: what each could do if the code is wrong, and the fence

All checks: `XDG_CONFIG_HOME` and the server's store in a fresh scratch folder (a wrong `configPath` otherwise writes into her real `~/.config`), a synthetic project, the machine registered for the check and revoked after, every command under `timeout`, `ps -eo pid,pgid,args` before and after to show no leftover `claude` or `codex`, no `LODGE_TOKEN` of a real server in the environment.

- **K1 · compiled binary, fake agent.** Little: the fake writes only its record file. Fence: run from the scratch folder, `FAKE_AGENT_RECORD` inside it.
- **K2 · real socket, loopback.** Binding wider than loopback exposes the runner socket and the minimal page to the network. Fence: bind `127.0.0.1` only and check with `ss -ltnp`; finish setup before the runner connects.
- **K3 · real `claude`, local.** A wrong folder mapping or cwd runs a session with her sign-in in her real checkout or home; a wrong mode lets it edit or run commands; a stop bug leaves it running. Fence: a fresh `git init` scratch repository with no remote as the only mapped folder; mode `default`; a brief that asks for a one-word reply and no tool use; `timeout 300`; after stop, `ps` shows no `claude`; confirm in passing whether `-p` asks for trust (I3) and whether the deny flags of I2 parse; costs a little subscription usage.
- **K4 · real `codex`, local.** Same as K3, plus Codex's own config may grant full access: pass `--sandbox read-only` explicitly in the check, confirm the flag names for I1, and run in the scratch repository.
- **K5 · real cloud.** `claude --cloud` uploads the folder as a bundle when it has no GitHub remote (`cloud:43`), so a wrong folder sends her files to the cloud; the network secret puts a project token in an environment; the test server is on the public Funnel. Fence: a throwaway GitHub repository (or a scratch folder with one synthetic file), a dedicated test environment with Custom network listing only the Funnel name, a dedicated lodge test project whose token is revoked and whose secret is deleted after; setup completed before the Funnel is opened, Funnel closed after; trust the scratch folder by hand first; archive the cloud session after; also run B1's leading `-` case against the real parser.
- **K6 · over the Funnel.** Exposes the production route; a wrong upgrade check is reachable from the internet. Fence: the test project and a machine revoked after; before connecting, an unauthenticated upgrade and a token in the URL from outside get 401.
