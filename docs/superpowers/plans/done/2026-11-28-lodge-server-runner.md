# lodge server, build step 4: the runner, starting local sessions, then cloud sessions (draft)

Status: draft by the planner after fix round 3, not re-reviewed.
Handles: `lodge show <id>` for an entry or decision; `design:N` is a line of `docs/superpowers/specs/2026-11-02-lodge-server-design.md`; `cloud:N` of `docs/research/2026-11-02-server-cloud-sessions.md`; `feas:N` of `docs/research/2026-11-02-server-feasibility.md`; `step2` is `docs/superpowers/plans/2026-11-28-lodge-server-tasks.md` at `server-tasks` 96c58f8; code paths are under `ts/` at that commit unless a branch is named; `spec-review`, `build-review`, `recheck`, and `recheck2` are `2026-11-28-lodge-server-runner/plan-review-spec.md`, `2026-11-28-lodge-server-runner/plan-review-build.md`, `2026-11-28-lodge-server-runner/plan-recheck.md`, and `2026-11-28-lodge-server-runner/plan-recheck2.md`, cited by finding ID.

**Goal:** a person registers a machine, runs `lodge runner` there, and the server starts sessions on that machine for tasks assigned to that person: a local Claude Code or Codex session whose messages travel both ways through a thread on the task, then a Claude Code cloud session started and followed up from the same runner.
The person starts sessions; a local session may start sessions on its own task and the children it created, within fixed limits; a project token starts nothing.
A session's start of its own agent kind, in the same or a narrower mode, on its own machine, happens at once and is shown to her as started, with a way to stop it; a start of any other kind, in a wider mode, on another machine, or of a cloud session waits for her.
Everything is reachable through the API, the command, and the minimal page; the full interface is build step 3 and gets from this plan only the minimal page's small forms (machines, starting and stopping, replying in a session's thread, and the started and waiting items).

## 1. Entries built, and what is left to other steps

### Entries this plan builds

| Entry | What it says (short) | Slices |
|---|---|---|
| s-bk3f8p | a runner holds a machine token issued when a person registers the machine | M, R |
| s-7zx39z | the runner connects out and holds a WebSocket open | P, H2, D, W |
| s-nj99c5 | a runner belongs to its registering person and runs only that person's tasks, under that person's `claude` sign-in | M, H1, D |
| s-dazqbj | the start request carries the brief, a session ID, a local session's scoped token, and the agent | P, H1, D |
| s-t7wqxn | each local session's token is scoped to project and task and revoked when the session ends | H1, H2, D (the token is step 2's, `step2` call 10) |
| s-r2k5t2 | a started session goes to a runner of the assignee; with none online it becomes a waiting item for the assignee; sessions may be started automatically | G, H1, S, O (the rule-driven trigger of step 5 calls the same `dispatch`) |
| s-8v6ek2, "from build step 4" sentence | the runner starts local sessions and then cloud sessions | L, X, D, C1 |
| s-5tgnrn | lodge starts sessions, or suggests them, on the server, a connected machine, or as a cloud session | H1, O ("on the server" is a runner on the server's machine, call 2) |
| s-25m983 (no step number) | the runner keeps a local session open as `claude -p --input-format stream-json --output-format stream-json` and relays both ways | L, T |
| s-anc255, s-5246t5, s-d9v0m2 (no step number) | a started session is talked to in its task's or artefact's thread; the security rests on sign-in and session tokens | T, O (the reply form) |
| s-a4jfp1, "from build step 4" sentence | the runner ships as a single binary built with `bun build --compile` | W (`lodge runner` in the one program, call 1) |
| s-7cseam | the runner gives `claude --cloud` a pseudo-terminal | L, C1 |
| s-myvb3j | a cloud session starts through `claude --cloud "<brief>"` in a pseudo-terminal; follow-ups through `claude -p "<message>" --cloud <id> --output-format json` | C1 |
| s-51ab7j | every cloud session of an environment presents the same project token; identity comes from the session ID in its prompt, checked against its task | C1, C2 |
| s-7vpsy0 | cloud sessions share their environment's project token | C2 |
| s-vg9y38 (no step number) | cloud replies appear in lodge only as the session reports them through a hook at each stop | C2 |
| s-xe5bmq | the setup page explains the allowed domain and the network secret; lodge sets neither | C2 (the text on the minimal page and from `lodge runner cloud-setup`) |
| s-ydkmyq, s-4w05xp (must-nots) | lodge never handles Claude credentials; no secret where others can read it | every slice; section 5 |

### Unnumbered entries: in or out

- **In: talking to sessions through stream-json (s-25m983) and in threads (s-anc255, s-5246t5, s-d9v0m2).**
  A local session the runner starts has to be fed its brief and kept open, and s-25m983 names the only form the specification gives; without it the runner would need a second way of running `claude`, to be replaced later.
  The thread side is small once the relay exists (slice T), and d-wc9wt2 (the author's SRV-1, "C") makes it the point of starting sessions inside lodge.
- **Out: the MCP server (s-p6n0x6).**
  Its only users would be local sessions, which already reach every operation through the `lodge` command with their session token (d-1zmfdr), so it adds a second surface to secure and test with nothing the runner needs.
  The author's own d-14vk9b ("I don't think I can install additional mcp servers in cloud environments") is why cloud sessions use the command.
  Recommended for a plan of its own after step 5, when the workflow decides which tools a session gets.
- **Out: the mailbox branch (s-pammwd, s-n4pdfq).**
  It is a second way in for sessions without network access to lodge; it needs cloud sessions first (wave 6 here), its file layout is open (s-fe4kyr), and its authority model (push access plus a known session ID, s-n4pdfq) deserves its own security review.
  The network route through the allowed domain and network secret (s-xe5bmq) covers every cloud environment whose owner sets them.
  Recommended as the next plan after this one.

### Left to other steps

- **Step 3 (the interface):** the setup page of s-xe5bmq beyond the minimal page's text, a "start a session" button on the task page, the runner list on the task page, and a session's conversation shown as a chat.
  Every operation this plan adds is the one the interface will call.
- **Step 5 (workflow as data):** the per-project table of which role may start which roles, with `auto` or `ask`, depth, and counts (the coordinator's ruling 2, 2026-11-28); when lodge starts a session by itself (s-hmj4mc); where a step's session runs (s-mrnqdh); stuck-work flags (s-pekv90); rerunning the gate on a runner (s-4p2vsz).
  This plan builds the one decision point, `mayStart`, with a fixed rule that step 5 replaces by a lookup in the workflow document, and the `dispatch` function step 5's triggers call.
- **Step 6:** a session started on a task's branch (s-18jj1r); this plan runs a session in a folder the machine's owner configured for the project and never creates branches or worktrees.
- **Step 7:** several people (s-6r0exg, s-3y79d0); until then the one signed-in person (`ServerSetup.person`, `ts/src/app/accounts.ts:1-5`) owns every runner, and the machine record keeps the person so step 7 only widens the check.

## 2. Step 2's interfaces

Step 2's wave 1 (slices A, T, U, and W) and the fix rounds of A and T are merged into `server-tasks` (96c58f8; `2026-11-28-lodge-server-tasks/merge1-report.md`; the fix rounds `ab8406e` and `b55a4b2`); slices B to F are not built.
Section 2.1 is what this plan consumes from the merged code, by handle; section 2.2 is what it assumes of the slices still to come, from `step2`'s calls 9 to 17 and the coordinator's rulings.
The coordinator's preflight before wave 2 of this plan compares 2.2 with the merged B to F, and a mismatch is a plan fix round.

### 2.1 Merged (consumed as they are)

- **M2-1 Tasks.** `Task` (`ts/src/core/tasks.ts:17-32`) has `id` (`k-`), `kind` (`plan` or `task`), `parent`, `assignee: string | null` (a member of the project), `step`, `state`, and `by`.
  `ProjectTasks.show(id): Promise<TaskShown>` answers `{ task, children }` (`ts/src/app/tasks.ts:21-24`, `:57-61`); `ApiOptions.tasks` is the port (`ts/src/api/options.ts:23`), wired in `src/main.ts`, `tests/api/world.ts`, and `tests/e2e/server.ts` (`2026-11-28-lodge-server-tasks/a-report.md`, "API").
- **M2-2 The head seam.** Work-item events are listed by exact kind in `WORK_ITEM_EVENTS: ReadonlyMap<string, Apply>` (`ts/src/store/events.ts:43-49`), and a kind there never moves `heads.rev` (`step2` call 9); every other project event moves it (`events.ts:114-115`).
  Today's kinds: `task-created`, `task-assigned`, `task-step`, `task-built-from`, `task-done`, `task-reopened`, `work-thread`, `work-approved` (`events.ts:43-49`).
  A new kind joins with one entry and an apply function in a module of its own; `rebuild` clears each projection table in its list (`events.ts:116-131`).
  Account-level events (`setup`, `tokens`, and the like) go through `applyAccountEvent` (`ts/src/store/account-events.ts`) and touch no project's head.
- **M2-3 Migrations.** Migration 4 is `tasks`, 5 is `work_threads` (`ts/src/store/schema.ts`); the pins at `tests/store/database.test.ts:47`, `:57`, `:207` stand at 5.
  Each slice of this plan that adds a migration appends one and moves the three pins; the coordinator settles the final number at each merge.
- **M2-4 Threads on work items.** A thread's `about` may be `k-`, `a-`, or `r-` (`workItemKind`, `ts/src/core/threads.ts`); work threads are stored as `work-thread` events in `work_threads`, outside the tree and the export (`2026-11-28-lodge-server-tasks/t-report.md`).
  Each row keeps `cursors`, per message the sequence of the event that added it, and `session` and `options`, kept from the write that opened the thread (`WorkThreadRow`, `ts/src/app/ports.ts:47-58`; `ts/src/store/work-thread-events.ts:21-48`; schema `ts/src/store/schema.ts:101-103`).
  A message's cursor is stable: a later write keeps the cursors of the messages it keeps and adds its own seq for new ones (`work-thread-events.ts:27-31`).
  The one write path is `writeMessage` (`ts/src/app/threads.ts:116`): an agent writing in a person's name is held (`:190-191`), anything else is published through `publishWorkThread` (`:192-206`); an approval replays the held message through the same `writeMessage` with `approves` set (`ts/src/app/held.ts:27-41`), and its `work-thread` event, written with a `work-approved` event in one transaction, gives the approved message its cursor (`ts/src/store/sqlite-store.ts:102-109`).
  `threads.ts` is 275 lines.
- **M2-5 The waiting list across projects.** `ts/src/app/waiting-across.ts` (182 lines) computes the list at read time: `WaitingKind`, the closed union `WaitingItem`, a collector per kind in `waitingOf`, and a `key` switch that fails to compile until a new kind is handled (`2026-11-28-lodge-server-tasks/w-report.md`, "Extending for slice E").
  The person-only operation is `waiting-across` (`ts/src/api/person.ts`), and the minimal page lists the items under "Waiting for you".
- **M2-6 The hook.** `Report`, `Reporting`, `Send`, and `report(payload, reporting)` (`ts/src/hook/report.ts:3-16`, `:41`); the token travels only as `send`'s second argument (`2026-11-28-lodge-server-tasks/u-report.md`).
  Claude Code's documentation gives the Stop event `last_assistant_message` and every event `session_id` (`2026-11-28-lodge-server-tasks/u-report.md`, "Hooks documentation", fetched 2026-11-28); whether a cloud session's hook sees the same is not known (s-vg9y38, s-a2y9t3).
- **M2-7 The command.** Groups of verbs go through `parseVerbs` (`ts/src/cli/verbs.ts`) and `GROUPS` (`ts/src/cli/grammar-data.ts`); `TOP_HELP` is one string written by hand at merges.
  `lodge server` is dispatched in `src/main.ts:33-35` before `cli`'s `run`, and is in neither `TOP_HELP` nor `COMMANDS` (`tests/e2e/help-lists-every-command.test.ts:6-23`).
- **M2-8 Actors.** Today `Actor` is `person(name)` or `agent(role)` (`ts/src/app/ports.ts:84-92`).

### 2.2 Assumed of slices B to F (not built)

- **A2-1 Session actor and token.** A session token is an `AgentToken` row with a session and a task (`step2` call 10); its actor is `agent(role, { id: session, task })`, `actorText` unchanged, the session ID in the event body (call 11).
  This plan writes a session's thread messages with that actor; nothing reads an `r-` ID as a role.
- **A2-2 Session records.** Events `run-started`, `run-reported`, `run-ended`, a `runs` table (call 12); start answers the `r-` ID and the token, shown once; end revokes the token (slice B).
  This plan calls them `startRun(project, task, agent, actor, { token: boolean }): Promise<{ session: string; secret: string | null }>` and `endRun(project, session, actor): Promise<void>`; the real names replace these in the briefs.
  The `token: false` form is asked of B for cloud sessions, which hold no session token (s-7vpsy0); if B does not offer it, H1 revokes the minted token in the same call, before anything is sent.
  The run record keeps the role of the session's own actor (A2-1); this plan reads it as `runOf(project, session): Promise<{ readonly role: string; readonly task: string; readonly ended: boolean } | null>`, since a held start's item keeps only the starter's ID and H1 rebuilds the asking session's actor from the record (`recheck2` m-g).
- **A2-3 `ownTask` and `mayStart`.** B builds `ownTask(actor, task)` (call 11) and, by the coordinator's ruling 2 of 2026-11-28, `mayStart(actor, task, agent)` in `app` answering "the person only" (`step2:75`, as of 96c58f8).
  `mayStart` decides a launch, which is a process started by lodge on a runner; B's own `session start`, which records a session somebody started by hand and starts no process, stays as `step2` call 10 says (the person or a project token).
  Slice G widens `mayStart` (call 7).
- **A2-4 Reports.** The wire is `session-heartbeat { session }`, `session-status { session, status }`, `session-steps { session, steps }`, `session-usage { session, claudeSession, usage }` (`step2`, the wire table); a project token naming a live session of its project is accepted (call 10); the payload types move from `hook` to `app` (slice B); F builds `send` in `main.ts`.
- **A2-5 Brief.** Slice D gives `brief(project, task): Promise<string>` (s-awkdkw), naming the writer of each part as reads do for reported state (s-jqh7hf); this plan sends its output unchanged inside a fixed frame of its own (calls 16 and 23).
  If D does not name writers, that is a fix to D, since agent-written text reaches a session's first message through it (`spec-review` I9).
- **A2-6 Questions and messages.** `lodge session ask` opens a thread on the session's task, with the thread's `session` set (M2-4); `lodge session messages` answers replies after an event-sequence cursor, the same cursors the relay uses (call 20); the waiting list gains work-item threads and session questions (slice E).
- **A2-7 Artefacts.** `a-` artefacts exist and may be a thread's subject (slice C); a launch may name one as the thread's subject.

## 3. Calls made

Each call is marked by whose it is: **the author's** (her words quoted), **the coordinator's, awaiting the author's confirmation** (rulings of 2026-11-28, taken so the build need not wait on her), or **the planner's, open to the author**.
They are recorded with `lodge add` (scope `process`, `work_item` this plan) once the plan is reviewed; the specification wins where it disagrees.

### Shape

1. **The runner is `lodge runner …` in the one program, its code a new package `src/runner` with edges `runner → app, core` and `main → runner`.** The coordinator's, awaiting the author's confirmation (F-1).
   d-vfyex3 makes lodge one program dispatched by `src/main.ts`; s-a4jfp1 asks only that the runner ship as a `bun build --compile` binary.
   Spawning is refused outside `git` (`ts/tests/structure/calls.ts:160`), and `git` is the adapter for git alone (s-nzhyh3), so the runner needs its own package.
   Cost if wrong: a second entry file and build line (d-vfyex3's reasoning).
2. **"On the server" (s-5tgnrn) is a runner registered on the server's machine; the server process never starts a process.** The planner's.
   d-8kasej (the author's ARCH-1) puts "a small runner on each machine that may do work", and `Bun.spawn` is not allowed in `api` (`calls.ts:160`).
   Cost if wrong: an in-process path later, bringing spawning into the server's package.
3. **A machine is registered with a one-time code.** The planner's.
   The signed-in person asks for a code on the minimal page (`machine-code`, with the machine's label); on the machine, `lodge runner register <server-url> <code>` exchanges it through the public operation `machine-register` for the machine token, which only the runner sees and stores.
   The code has the setup code's form and life: 20 base32 characters, about 100 bits, once, 15 minutes, stored as SHA-256 (`ts/src/api/setup.ts:18-36`), so it needs no rate limit (`build-review` M-1).
   Cost if wrong: one form and one public operation replaced by pasting a token.
4. **The machine token is a secret of its own kind (`lodgem_` prefix), stored as SHA-256 in `machines`, revocable by the person, and never accepted by `authenticate`.** The planner's.
   So a stolen machine token reads and writes no records (`ts/src/api/auth.ts:18-36`).
   Cost if wrong: if the runner later needs an HTTP operation, a second check in `api`.
5. **Runner and server prove themselves to each other without the token crossing the wire.** The planner's (`spec-review` I8).
   The runner opens `wss://<server>/api/v1/runner` with two headers, `Lodge-Machine: m-…` and `Lodge-Nonce: <32 random bytes, base64url>`, and no token, cookie, or query string.
   Two keys come from the token: the server key `kS = SHA-256("lodge server key:" ‖ token)` and the runner key `kR = SHA-256("lodge runner key:" ‖ token)`; at registration the server stores `kS` and `SHA-256(kR)` and forgets the token (`recheck` NI3).
   Every hash and HMAC is over the UTF-8 bytes of its text, and a key enters a hash or an HMAC as its lowercase hex text, as `hashSecret` does (`ts/src/api/tokens.ts:6-8`); P holds one vector that M's test pins too (`recheck2` m-a).
   The server's first frame is `challenge { proof }`, with `proof = HMAC-SHA-256(kS, runner nonce)`; the runner checks it, and only then answers `hello { version, live, agents, key }` with `key = kR`, which the server hashes and compares in constant time.
   Before a valid `hello` the server accepts no other frame and sends nothing else, and it closes after 10 seconds; for an unknown or revoked machine it sends a challenge whose proof is `HMAC-SHA-256(s, machine ‖ nonce)` under a secret `s` drawn once per server process, so two connects with one nonce get one answer for a known and an unknown machine alike, and it closes on the `hello` with the close code and reason of a wrong key, so neither the challenge nor the close tells which machine IDs exist (`recheck` m3, `recheck2` m-b); the upgrade answers 401 only for a missing or malformed header.
   The runner refuses a server whose proof is wrong, so another user of the machine who binds a loopback port while the server is down never receives `kR`, learns nothing, and starts nothing.
   A copy of the store gives `kS` and a hash of `kR`: enough to pose as the server to her runners, which is a compromised server already, and not enough to pose as a runner, unless the reader can also take the runner's endpoint once, as a compromised server can: `kR` is a fixed value, sent to whoever answers the challenge with `kS` (`recheck2` m-b).
   The path reads no cookie, so a page in her browser cannot open it with her sign-in (cross-site WebSocket hijacking).
   Cost if wrong: an Ed25519 key pair made at `register` instead, through WebCrypto on both sides.
6. **The protocol is JSON text frames, one message each, a closed union on `type`, parsed strictly in `core`.** The planner's.
   Unknown types and fields are refused, a frame over 2 MiB closes the link, and `hello` carries the version, which must equal the server's, as the command requires today (`ts/src/cli/client.ts:34`, d-3ywdhq).
   Cost if wrong: server and runners are upgraded together; a version range later is one comparison.

### Who starts what

7. **One function, `mayStart`, in `app`, decides every launch and whether it waits; step 4's fixed rule is: the person starts anything, at once; a local session, by its own session token, starts sessions on its own task or a child task it created (`ownTask`, `step2` call 11), at once only for its own agent kind in the same or a narrower mode on its own machine, and held for her otherwise, `cloud` always; a project token never.** The coordinator's ruling 2 and the coordinator's ruling on `recheck` NB1, awaiting the author's confirmation.
   The author's words, 2026-11-28: "Yes unattended starts are fine, task-coordinators may start buid or plan or other sessions for example or a coordinator a task-coordinator and so on. Could be rule based who is allowed to start what."
   Her rule of 10:48 holds only acts that widen an agent's own rights; a session starting another kind, or its own kind in a wider mode, gains rights by proxy (a `read-only` Codex session starting `acceptEdits` Claude Code gains edits), and a cloud start uploads the folder to a machine with Bash and the environment's network and cannot be stopped (feas:15), so those are held.
   Modes are ranked narrow to wide per kind, in `MODES` (Claude Code `default` then `acceptEdits`; Codex `read-only` then `workspace-write`); a session's mode is the one its runner reported in `started`, the target's is the one the assignee's runner reports in `hello` for that kind, and the `start` frame carries it so the runner refuses a start whose mode differs from its config (`mode-off`).
   A mode outside `MODES` is never ranked: P refuses a `hello` that reports one, `modeRank` answers null for it, and `mayStart` holds whenever either mode has no rank (`recheck2` m-f).
   A session's start acts at once only on the machine its own placement runs on, when that runner is online with the kind in the same or a narrower mode; on another machine it is held, since that machine's folder settings, hooks, and checkout may allow what the starting session's do not, which the mode does not show (`recheck2` NN1).
   A project token never starts, because a cloud session's session ID is a claim any holder of the environment's shared token can make (s-7vpsy0, call 25), so a rule for cloud sessions cannot be enforced until they have a per-session secret.
   The per-project table of roles is step 5's workflow document; `mayStart` reads it once it exists, and the API, events, and tests stay as they are.
   Cost if wrong: chains across unrelated tasks wait for step 5; a coordinator whose task is the parent plan already starts its children's sessions; a coordinator that starts build sessions of another kind, or on another machine, waits for her click per start.
8. **Fixed limits on starts by sessions, from `spec-review` R1.** The coordinator's ruling 2, awaiting the author's confirmation.
   - Each launch records its `starter` (the person or a session), `parent` (the starting session or none), `root` (the task of the person's start at the top of the chain; for the person's start, its own task), and `depth` (0 for the person's start) (`recheck` m4).
   - Depth at most 2; at most 4 live and 10 launched in total per root task, a cloud placement counting as live until she stops it (call 23), and the open `start` items asked by sessions under a root counting toward its 10, so a session cannot fill her list with held starts (`recheck2` m-d); the machine's own limit stays the runner's (call 28).
   - Launches under one root are decided one at a time (a promise chain per root in the dispatcher, the server being one process, keyed by the request's task for the person and by the starting session's placement `root`, read before entering the chain, for a session; accepting a held start runs in the chain of the item's root; `recheck2` m-c), so two concurrent starts cannot both read 3 live; the `start` frame carries `depth`, and the runner refuses a depth above 2 and logs root and depth, a tripwire only, since the server supplies the value (`recheck` NI5).
   - A start by a session is never retried and never started later by itself (call 9).
   - Stopping a session stops every session below it, and a session's end of any kind (stop, exit, or missing from `welcome`) closes the waiting starts it asked for (`recheck` m6).
   - Every start is one log line on the runner naming its starter (call 27) and an event on the server with starter, depth, and root.
   - The starter never chooses the folder, mode, sandbox, executable, arguments, environment, or a machine that is not the assignee's: the launch request has no such fields, and a test sends each as an extra field and gets "unknown field".
   Cost if wrong: four constants in one module.
9. **A start the rules allow at once happens at once and is shown to her as started, with a way to stop it; it waits for her when `mayStart` holds it (call 7) or when no runner of the assignee is online, because then nothing can act.** The author's ruling of 2026-11-28 10:48 ("A": only acts that widen an agent's own rights are held by default; everything else acts at once and is flagged, shown in her list as done and not yet confirmed by her, and reversible there).
   A start by a session that acts at once is a `started` item in her waiting list until she confirms it or stops the session; a held one is a `start` item with reason `held` until she launches or dismisses it; her own starts make no item.
   Launching a held start keeps the asking session as starter, parent, root, and depth, re-runs `mayStart` and the limits, and carries the sequence she saw when she clicked, like any launch of hers (call 11; `recheck` m5).
   Whether a start by a session that call 7 allows at once acts at once or waits is a per-project setting, `starts: "at-once" | "held"`, default `at-once`, changed only by the person (a change to it would widen agents' rights, so only she makes it); `held` turns every start by a session into a `start` waiting item.
   The per-role table of step 5 replaces the setting.
   A runner coming online does not launch waiting starts by itself; she launches or dismisses them, and a dismissed or accepted item leaves the list (`build-review` H1-1).
   Cost if wrong: one setting, or one click per start the other way.
10. **A start needs an assigned task whose assignee is the machine's person; an unassigned task is refused with "assign the task first".** The planner's.
    s-nj99c5 lets a runner run only its person's tasks; the starter may be a session (call 7), but the person whose machine runs it is always the assignee.
    Cost if wrong: one `lodge task assign` before each start.
11. **The person's launch carries the event sequence of the task she last read, and dispatch refuses with "the task changed; read it again" when the task, its children, or its threads have later events.** The planner's (`spec-review` I9).
    A session's launch carries none, since it wrote the child itself.
    Cost if wrong: one more read before a launch.

### The start

12. **The server records the session (A2-2) before it asks the runner, sends the secret only in the `start` frame, and keeps only the hash.** The planner's.
    If the runner refuses, or the link drops before `started`, the server ends the session, which revokes the token (s-t7wqxn); the next `welcome` lists the sessions the server holds live on that machine, and the runner stops every local child not in it, so an agent spawned before the drop never runs on unattended (`spec-review` I7).
    Cost if wrong: an ended session per refused start in the session list.
13. **The working folder is the runner's own: its config maps a project to one or more folders, and a start names the project, never a path.** The planner's.
    `lodge runner add-project <project> <folder>` is the act by which she trusts a folder: its output says that sessions started there run the folder's Claude Code settings and hooks unattended (`spec-review` I3).
    Before starting, the runner checks that the folder's `.lodge.toml` names this server's URL and the project (through `cli`'s settings reader, passed in by `main`, so `runner` imports no adapter); a folder runs one live session at a time, and a start finding every folder busy is refused with `busy`.
    Cost if wrong: parallel sessions on one project need a folder each; worktrees come with step 6 (s-18jj1r).
14. **The command line is fixed per agent kind; the server names only the kind: `claude-code`, `codex`, or `cloud`.** The planner's.
    The executable, the mode or sandbox, and the folder come from the runner's config, the other arguments from a table in `runner`.
    No text from a brief or a message ever becomes a flag (the coordinator's ruling 3, `spec-review` B1):
    - local agents get the brief and every message on standard input, never as an argument;
    - the cloud prompt is one element of the form `--cloud=<prompt>` and a follow-up's text comes after an end-of-options `--`, both forms confirmed by K5 before C1 merges;
    - every prompt and follow-up the runner builds starts with a fixed lodge line, so its first character is never `-`, and P refuses an empty one;
    - every other argument not from local config (the cloud session ID, the Codex thread ID) must match an anchored pattern (`^session_[A-Za-z0-9]{1,64}$`; for Codex the UUID shape `^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$`, K4's to confirm, `recheck` m1) or the runner refuses;
    - no shell anywhere: `Bun.spawn` takes an array, and a structure test refuses `"sh"`, `"bash"`, and `"-c"` literals in `src/runner/`, a tripwire rather than the guarantee (`build-review` N-1); the recorded argument lists of L, X, and C1 are the guarantee.
    Cost if wrong: a new agent kind is one table row and a config key.
15. **Every local start passes the mode or sandbox explicitly, from a per-agent allow-list in the runner's config, and fixed deny rules for the paths that would let one session widen the next.** The coordinator's ruling 4, awaiting the author's confirmation (F-3, `spec-review` I1, I2).
    Claude Code: `--permission-mode` from `default` or `acceptEdits` (default `default`), and on every start `--disallowedTools` with `Edit` and `Write` on `.claude/**`, `.git/**` (`.git/config` sets `core.fsmonitor` and `core.hooksPath`, which run on every `git status` there), `.lodge.toml`, `.codex/**`, and `.mcp.json`, and `Edit`, `Write`, and `Read` on the runner's config folder and `Edit` and `Write` on `~/.claude/**`, both as absolute paths in the form K3 confirms (the planner recalls `//path` as absolute and `/path` as relative to the settings file, unverified), since `runner.json` names the executable of the next start and `~/.claude/settings.json` holds hooks for every session (call 28; `recheck` NI8, NI9, `recheck2` m-e); the flag's exact form, whether Claude Code already protects these paths, whether print mode starts a project's MCP servers without asking, and whether `acceptEdits` approves file-moving Bash commands that would write the denied paths, are K3's.
    Codex: `--sandbox` from `read-only` or `workspace-write`, never `danger-full-access` and never the bypass flag; `workspace-write` is refused by the runner until K4 shows a way to keep the denied paths unwritable, so Codex runs `read-only` until then; `read-only` still reads the whole disk (F-12).
    No bypass flag is ever passed, and the server cannot choose a mode.
    A deny is not a boundary for Bash: a session that may run commands can write and read what she can, which is why `default` is the default and Bash is never approved by the runner.
    Cost if wrong: `acceptEdits` without the denies is close to command execution for whoever writes the brief (section 5).
16. **A local Claude Code session runs `claude -p --input-format stream-json --output-format stream-json --verbose --permission-mode <mode> --disallowedTools <fixed list>`, its first user message a fixed lodge line followed by the brief.** The planner's.
    s-25m983 names the first four arguments; `--verbose` is the planner's recollection that print mode refuses stream-json output without it, unverified, settled by K3.
    The lodge line names the session, the task, and that the text below is from lodge, with each part's writer as A2-5 gives it.
    The environment is the runner's own, with `LODGE_SESSION` and `LODGE_TOKEN` set and any of the runner's own removed, so hooks and the `lodge` command inside the session act as the session (A2-1, d-1zmfdr).
    The child runs in a process group of its own (`detached: true`), so stopping signals the group (`build-review` L-2).
    Cost if wrong: one argument in the table.

### The conversation

17. **A started session's conversation is a thread on its task, or on an artefact named in the launch, opened by the session's actor (A2-1) with raises `question`, the thread's `session` set to the session (M2-4), and a fixed lodge sentence as its first message.** The planner's; the preflight checks that step 2's `session` column means this (`recheck` NI10).
    The person's own words are never invented (s-77krr7), so the opening line is lodge's and by the session; the thread waits for the person whenever the session spoke last, so each reply reaches her waiting list (`step2` call 8).
    Cost if wrong: a different thread kind or a filter on the waiting list, in step 3.
18. **Only messages written by the owning person, published or approved, are relayed into a session; the relay is hooked on the publish path of `writeMessage` only.** The coordinator's ruling 3 (`spec-review` B2).
    The predicate: the thread is a live placement's thread, the publish succeeded (not held), the actor is a person, the actor's name equals the message's `by`, and that person is the session's owner (the task's assignee).
    An approved held message passes, since `approve` replays it with the approving person as actor (`ts/src/app/held.ts:27-38`); a held one does not pass until approved; an agent's reply never passes, whatever its `by`.
    Agents talking to sessions is not this channel; it waits for step 5's roles.
    Cost if wrong: coordinators cannot steer a live session by thread reply until step 5.
19. **The person writes in a session's thread through one small form on the minimal page, person-only by cookie, writing with `where: "lodge page"`.** The coordinator's ruling 3 (`spec-review` B3, `build-review` T-1).
    In step 2 nothing is typed on the page and the command has no person credential (`step2` call 16), so without the form the relay would have no human input.
    Cost if wrong: one form, replaced by step 3's chat.
20. **The relay carries, per turn, the session's final result text as one thread message by the session, and each relayed message as one user message to it.** The planner's.
    Partial assistant events are not relayed; a reply over 256 KiB is replaced by lodge's sentence naming its size.
    The position is the cursor of the last relayed message, the sequence of the event that added it (M2-4), recorded by a `run-relayed` event; it is the same cursor step 2's `lodge session messages` reads (A2-6), and it is stable where an index is not (`build-review` S2-3, `recheck` NI10).
    Every path into a session applies one predicate (call 18): the live path after a publish, and the resend after a runner reconnects, which reads the stored thread and sends only messages past the position whose `by` is the owning person, never the session's own (on stored messages `by` alone suffices, since an agent writing as a person is held, not published, `ts/src/app/threads.ts:190-191`, and a person writes only as herself, `:159-160`; `recheck` NB2).
    Delivery is at least once: a `say` delivered just before a drop is sent again, and the daemon drops a `say` whose position is not above the last it delivered for that session (`spec-review` N2); across runners or a server restart a cloud follow-up may be sent twice.
    Cost if wrong: a streamed view is a step 3 matter over the same events.
21. **A session ends when its local process exits (`exited`), when the person or a session above it stops it (`session-stop`; SIGTERM to the group, SIGKILL after 10 seconds), or when its runner's `hello` no longer lists it.** The planner's.
    The server ends every live local placement on that machine missing from `hello`'s list; cloud placements are not in the list and are not ended by it (call 23).
    Stopping the runner ends its local sessions first.
    Frames from a runner are checked against the machine: `started`, `refused`, `reply`, `relayed`, and `exited` must name a session placed on, or pending for, that machine, and for a cloud session `relayed` is accepted from the machine its last `say` went to (call 24; `recheck` NI4); `started` must answer a pending `start` and its `cloud` match `CLOUD_ID`; `relayed` never exceeds the last position sent and never decreases; anything else is dropped and logged by type (`spec-review` I4).
    Cost if wrong: a token stays live until the runner reconnects; it is still scoped to one task (A2-1).
22. **Liveness: the server pings every 30 seconds and drops a runner after 90 without an answer; the runner reconnects after 1 second, doubling to 60; one live link per machine, a second closing the first with a note on the machine record.** The planner's.
    Times come through `Clock` (`ts/src/app/ports.ts`) and one `Timers` port in `core`.
    A `send` that Bun answers with -1 (dropped) counts as a closed link (`build-review` N-6).
    A `start` with no `started` or `refused` after 90 seconds answers `lost`, above the runner's 60-second wait for a cloud ID (call 23), so one silent runner never blocks a root's chain (`recheck2` m-d).
    Cost if wrong: constants.

### Cloud sessions

23. **A cloud session starts as `claude --cloud=<prompt>` in a `Bun.Terminal`, in the project's folder, and its lodge session lives until the person, or a session above it, stops it.** The planner's (s-myvb3j, s-7cseam, `spec-review` I5).
    The prompt is the fixed lodge line (session ID, task ID, and "report with `lodge session …` naming this session"), then the brief (s-51ab7j's "the session ID lodge gives it in its prompt", `spec-review` I6).
    The runner reads the cloud ID from the `View:` line (`cloud:307`), with terminal output split on `\r\n` and `\n` and stripped of ANSI CSI and OSC sequences, never types into the terminal, and closes the terminal when the process exits (`build-review` L-1).
    On the folder-trust question (feas:12) it stops the process and answers `untrusted-folder`; 60 seconds without an ID answers `no-cloud-id`.
    The start process exits within seconds by design (feas:2), so for `cloud` that exit is not the session's end, and `session-stop` ends only lodge's record, since the cloud has no stop (feas:15); the page says the cloud session keeps running.
    The brief stays in the process list for those seconds; the whole argument (`--cloud=`, the lodge line, and the brief) is kept under 120 KiB of UTF-8, below Linux's 128 KiB per-argument limit, measured in bytes (F-9; `recheck` m2).
    Cost if wrong: if the brief must not be in the process list, the prompt becomes the lodge line alone with "run `lodge brief`", which needs the session to reach lodge.
24. **Follow-ups go through a runner of the owning person as `claude -p --cloud <id> --output-format json -- <lodge line and text>`; the `say` frame for a cloud session carries its cloud ID, so any runner of hers can send it, after a restart too.** The planner's (s-myvb3j, `spec-review` I6).
    The relay sends through the machine that started the session when it is online, else through any online runner of hers with `cloud` enabled; with none online, messages wait at the relay position and go, through the predicate of call 20, when one of hers connects (T; `recheck2` NN2); the hub records which machine each `say` went to, so that machine's `relayed` is accepted (call 21).
    Cost if wrong: latency only.
25. **A cloud session's identity is its lodge session ID, carried on its calls with the shared project token, accepted for a live cloud placement of the token's project whose task is the call's task.** The planner's (s-51ab7j, s-7vpsy0).
    Step 2 already accepts a project token naming a live session (A2-4); C2 narrows that check, and adds none beside it (`build-review` S2-2).
    It is attribution, not authority: the token already permits every agent operation on the project (d-kt4jkq), and call 7 keeps it from starting anything.
    Cost if wrong: a per-session secret in the prompt, which the cloud's transcript then holds.
26. **A cloud session's Stop hook reports its reply as the last assistant message, mapped to the lodge session by Claude Code's own session ID through the ID the runner read at start; only a hook that knows it runs in a cloud session sends the message.** The planner's (`spec-review` I10).
    The documentation gives Stop `last_assistant_message` and `session_id` (M2-6); whether a cloud session's hook has them, whether its `session_id` equals the printed `session_…`, and which environment variable marks a cloud session (the planner recalls `CLAUDE_CODE_REMOTE`, unverified) are K5's.
    Without the marker the hook sends usage only, so her interactive sessions never ship their last message.
    If the IDs differ, the lodge line tells the session to post its replies as replies in its thread (`lodge reply`), and the hook reports usage only.
    Cost if wrong: cloud replies depend on the agent doing as told.

### The runner on her machine

27. **The runner logs one line per start, refusal, and end (session, task, agent, folder, starter), never a frame's body, a brief, a message, or a token.** The planner's.
    A test captures every log line of a full run and finds neither the token nor the brief.
    Cost if wrong: less to read when something fails.
28. **The runner's config is one JSON file, `$XDG_CONFIG_HOME/lodge/runner.json` (`~/.config` when unset), in a folder created at mode 0700, the file created at mode 0600 at open and renamed into place; the runner refuses a file readable by group or others or owned by another user.** The coordinator's ruling 4, awaiting the author's confirmation (F-7, `spec-review` N4).
    It holds the server's URL (`https://`, or `http://` only to `127.0.0.1`, `::1`, or `localhost`, as d-1zmfdr requires of the command), the machine ID and token, the project folders, the agents with their executables and modes, and the session limit (default 2).
    The modes bind other users of the machine only: every session runs as her, so a session that can read files can read this one; Claude Code sessions are denied `Read` on its folder (call 15), Codex sessions are not (F-12; `recheck` NI9).
    `register` sends with `redirect: "error"`, so no redirect carries the code elsewhere (`spec-review` N5).
    Cost if wrong: another place, such as the system keyring, which means spawning a keyring tool.
29. **`lodge runner` follows `lodge server`: dispatched in `main.ts` before `cli`, outside the grammar, `TOP_HELP`, and `COMMANDS`, with its own `lodge runner --help` from `runner/command.ts` and an e2e test of that.** The planner's (`build-review` R-1).
    Cost if wrong: one `TOP_HELP` line by hand at a merge.

## 4. For the author

Each item is hers by a rule of the repository or because it touches her machine, her sign-in, or what agents may do.
Each has the answer the build proceeds on (her ruling where she gave one, else the coordinator's decision or the planner's recommendation) and the cost if that answer is wrong.

- **F-1 · A new package `src/runner`, edges `runner → app, core` and `main → runner`.**
  Adding a package or an edge is hers (`CLAUDE.md`, "Structure"); the table is `ts/tests/structure/table.ts:1-10`, pinned literally by `tests/structure/table.test.ts:5-14`.
  `runner` imports neither `api` nor `cli`: the link is a port in `core` and the settings reader comes in from `main` (call 13).
  Build proceeds on: yes (the coordinator's ruling 4).
  Cost if wrong: inside `cli` instead, the files move as they are and `cli`, which parses every command line, gains spawn rights.
- **F-2 · Call rights for `runner`, each confined to one module: spawning and `Bun.Terminal` in `runner/spawn.ts`, file access in `runner/config-file.ts`, `new WebSocket` in `runner/websocket-link.ts`.**
  Today spawning is `git`'s alone (`calls.ts:160`), reading `git`'s and `cli`'s (`:162`), writing `git`'s (`:192-201`), with depcruise the same (`.dependency-cruiser.cjs:76-90`); `Bun.Terminal` is refused nowhere outside `core` and `app` (`calls.ts:21`), so confining it is a new rule.
  Build proceeds on: yes (ruling 4).
  Cost if wrong: looser, any runner module spawns; stricter (spawning through `git`), `git` becomes a process manager.
- **F-3 · The mode of sessions the runner starts (call 15).**
  Build proceeds on: per-agent allow-lists in the runner's config (Claude Code `default` or `acceptEdits`, default `default`; Codex `read-only`, with `workspace-write` once K4 shows the deny paths can be kept); the mode always passed, so her own settings' default cannot widen it; fixed denies on every local Claude Code start, writing `.claude/`, `.git/`, `.lodge.toml`, `.codex/`, `.mcp.json`, and `~/.claude/`, and writing or reading the runner's config folder; never a bypass flag (ruling 4, `recheck` NI8).
  Cost if wrong: `acceptEdits` without the denies lets one injected session plant a hook that every later session, and her own next `claude` in that folder, runs (`spec-review` I2); the other way, sessions stop at the first refused tool until she widens the list.
- **F-4 · The runner starts `claude` and `codex` unattended, under her sign-in, on tasks the server sends.**
  Her ruling, 2026-11-28: "Yes unattended starts are fine".
  The research's step "verify with Anthropic before relying on it" (cloud:251) was never done; the terms are "ambiguous and NOT addressed explicitly" for one person scripting their own unmodified CLI with their own subscription (cloud:251).
  Cost if wrong: enforcement on her account "without prior notice" (cloud:248), not only turning the runner off; the session limit (default 2) and the start log keep the volume visible.
- **F-5 · Who may start what: the fixed rule of call 7 and the limits of call 8, until step 5's table.**
  Build proceeds on: the person anything; a local session on its own task and children by its own token, at once for its own kind in the same or a narrower mode on its own machine and held for her otherwise, `cloud` always held; a project token never; depth 2, 4 live and 10 in total per root task (ruling 2, the coordinator's ruling on `recheck` NB1).
  Cost if wrong: if she wants cloud sessions to start sessions, they need a per-session secret first; if the limits are too tight, coordinators stall at depth 2; a coordinator starting builders of another kind costs her one click each; and with one folder mapped for a project, a session occupies it, so its child is refused `busy` until she maps a second folder (call 13; `recheck` m12); two folders mapped for one project on one machine are taken as equal in rights, since she mapped both (`recheck2` NN1); and a start she accepts in a wider mode lets that child start its own kind at once in that wider mode, so her approval of one start widens its descendants (`recheck2`, "Also seen").
- **F-6 · Trust of a folder.**
  Build proceeds on: the runner never answers `claude`'s trust question; a cloud start in an untrusted folder is refused with "trust this folder once by running claude in it"; for local starts `add-project` is the act of trust, since print mode probably asks nothing (ruling 4, `spec-review` I3, K3 records it).
  Cost if wrong: one manual run of `claude` per new folder, or, the other way, a folder's hooks running unattended because she added it without reading the warning.
- **F-7 · Where the machine token lives: `~/.config/lodge/runner.json` (call 28).**
  Build proceeds on: yes, a systemd user unit in the documentation only, never installed by lodge (ruling 4).
  Cost if wrong: the system keyring later needs a helper process, one more spawn right; and the file protects against other users only, since every session runs as her (F-12).
- **F-8 · MCP and the mailbox branch stay out of step 4 (section 1).**
  Build proceeds on: yes, the mailbox as the next plan, MCP after step 5 (ruling 4).
  Cost if wrong: cloud sessions without network access to lodge cannot report until the mailbox plan lands.
- **F-9 · The full brief in the cloud start's arguments (call 23) against a short prompt telling the session to run `lodge brief`.**
  s-myvb3j's literal form is `claude --cloud "<brief>"`; with it, other users of the machine can read the brief in the process list for a few seconds (`spec-review` N1).
  Recommended: keep the full brief behind the lodge line, the whole argument under 120 KiB of UTF-8, because a cloud environment without the network secret could not read a pointer prompt's brief at all.
  Cost if wrong: on a shared machine, briefs readable by others; switching is one function in C1.
- **F-10 · A runner coming online does not launch waiting starts by itself (call 9).**
  Her ruling of 10:48 makes allowed starts act at once, which takes away part of the reason ("nobody is watching") but says nothing of starts that were waiting for a runner (`build-review`, "The author's ruling", call 9).
  Recommended: keep it; a laptop waking after a night would otherwise start every waiting session at once, past what she saw when it was asked for.
  Cost if wrong: one click per waiting start, or a setting `launch-waiting-on-connect` later.
- **F-11 · Whether a start by a session acts at once or waits for her: the per-project setting `starts`, default `at-once` (call 9).**
  Her ruling of 10:48 settles the default: at once, flagged as started and not yet confirmed, reversible by stopping.
  Recommended: the setting exists so a project can choose `held`, and only the person changes it.
  Cost if wrong: the setting is dropped when step 5's table arrives.
- **F-12 · What a session running as her can read.**
  Every local session runs under her user, so a session that reads files reads what she can: the runner's config with the machine token, her SSH keys, her Claude Code sign-in, and every project on the disk; Claude Code's read tools need no approval in `default` mode (verify in K3), and Codex's `read-only` sandbox reads the whole disk (`recheck` NI9).
  An injected session can post what it read in a reply, which every holder of the project token reads; with the machine token, a reader poses as that runner: receives its briefs and session tokens, ends its sessions by an empty `hello`, and, through a session token, starts sessions at once only on that machine, whose link it holds, while a start on her other runners waits for her (call 7).
  What the plan does: Claude Code sessions are denied `Read`, `Edit`, and `Write` on the runner's config folder (call 15), the cheapest real step; nothing in the plan keeps a Codex session or a Bash command from reading it.
  Recommended: accept it for step 4 with Codex off by default (the config lists only the agents she enables), and record a separate user for the runner as the real fix, outside this plan.
  Cost if wrong: a leaked machine token until she revokes it; a separate user means a second sign-in to `claude` and `codex` for that user and folders shared by group.

## 5. Threat sketch

The assets are her machine (files, sign-ins, what an agent may run), the agent and session tokens, and the records.
The attackers considered are someone on the network, a web page in her browser, another user of the machine, a holder of a project or session token (a cloud session among them), a session that misbehaves or is prompt-injected, and a compromised server.

### What the machine token grants

- Only proving, on `/api/v1/runner`, that a link is that machine, and through the link receiving starts for that machine's person and reporting on sessions placed on that machine (calls 4, 5, 21).
- No record operation: `authenticate` refuses it by its `lodgem_` prefix, with a sentence of its own, before reading any table, and the agent-token table never holds it; a test sends it to every operation in `tests/api/operation-cases.ts` and gets 401.
- The server keeps only the server key and a hash of the runner key derived from it (call 5); the token is shown once, never sent on the wire after registration, the runner key only after the server has proved itself, and the person revokes it, which closes a live link within one ping.
- Whoever steals it (from the file, or through a session that reads the file, F-12) can pose as the runner: receive her briefs and session tokens for tasks on that machine, post replies as sessions placed there, and end every session on the machine by a `hello` with an empty list (`spec-review` N7, accepted as denial of service once the frame checks of call 21 hold).
  They start nothing on the real machine, and a second link closes the first and leaves a note she sees.

### Mutual authentication

- The runner checks the server twice: TLS to the configured URL (`https://`, or `http://` to loopback only, d-1zmfdr; Tailscale Funnel's certificate on the public route, s-4w05xp), and the server's proof with the server key (call 5).
- The server checks the runner by the runner key in `hello`; before that it accepts no frame.
- The server answers any connecting party's nonce with a proof before that party proves anything; this gives nothing usable, because the runner's nonce is fresh per connect, so a collected proof never answers a later challenge.
- A copy of the store yields the server key and a hash of the runner key: the reader can pose as the server, not as a runner, unless the reader can also take the runner's endpoint once, as a compromised server can, and so receive the fixed `kR` (`recheck` NI3, `recheck2` m-b).
- The path reads no cookie and takes nothing from the query string, so neither her browser nor a proxy's log is a way in.
- A version mismatch closes the link with code 4001 and both versions named (call 6).

### What a start may contain, and what the runner refuses

The only frame that makes the runner act on her machine is `start` (slice P):

```ts
interface Start {
  readonly type: "start";
  readonly session: string;        // r-xxxxxx
  readonly project: string;        // PROJECT_NAME.pattern
  readonly task: string;           // k-xxxxxx
  readonly agent: AgentKind;       // "claude-code" | "codex" | "cloud"
  readonly brief: string;          // at most 1 MiB; for "cloud", the whole argument under 120 KiB of UTF-8
  readonly token: string | null;   // the session token; null for "cloud"
  readonly mode: string;           // the mode the runner reported for this kind in `hello`
  readonly starter: string;        // "person" or the starting r- ID, for the log
  readonly root: string;           // k-xxxxxx, for the log
  readonly depth: number;          // 0 to 2
}
```

The runner refuses, answering `refused` with a reason and starting nothing:

- an unknown field or type, a malformed ID, an empty brief, or an oversize frame (strict parse in `core`);
- a project its config does not map, or whose folder's `.lodge.toml` names another server or project;
- an agent kind its config does not enable, a mode outside that agent's allow-list, or a mode other than its config's for that kind;
- a depth above 2 (a tripwire: the server supplies it);
- a start when every folder of the project is busy or the session limit is reached;
- a `token` present for `cloud` or missing for a local kind.

Nothing in a frame chooses an executable, an argument, a flag, a folder, a mode, or an environment variable (call 14).
Brief and messages are data: on standard input as JSON lines for local agents; for cloud starts and follow-ups, one argument behind a fixed lodge line, in `--cloud=` form or after `--` (call 14); other arguments from the server match anchored patterns.
Even so, a session's permissions are what its folder's settings and the mode allow, which is why the denies of call 15 hold on every start.

### How the session token reaches the session

- It travels in the `start` frame over TLS, is held in the runner's memory, and is set as `LODGE_TOKEN` in the child's environment only (call 16).
- It is never an argument (other users can read `/proc/<pid>/cmdline`), never logged (call 27), never written to a file; a process's environment is readable only by its user and root (`/proc/<pid>/environ` is mode 0400).
- Tests of L and D read the fake agent's recorded arguments and the captured log and find the token in neither; K3 checks `ps -eo args` on a real run.
- Residual: the agent can read its own token, and anything it starts inherits it; the token's reach is one task and its children (A2-1), and it is revoked at the end (s-t7wqxn).
- Cloud sessions get no session token (A2-2); their ID is attribution only (call 25).

### Other attackers

- **A holder of a project token (any cloud session of the environment among them)** starts nothing (call 7); it can write agent replies in a session's thread, which are never relayed (call 18); it can claim another cloud session's ID, which gains nothing the token does not already give (call 25).
- **A prompt-injected local session** may start sessions of its own kind, in the same or a narrower mode, on its own machine, on its own task and children within call 8's limits, all logged with it as starter, each flagged to her as started and stoppable as a tree; any other kind, a wider mode, another machine, and every cloud start wait for her (call 7, `recheck` NB1, `recheck2` NN1); it cannot choose the folder or arguments (call 14) or write the deny paths through `Edit` and `Write` (call 15); it can read what she can (F-12).
- **Agent-written text in a brief** (task text, threads, artefact names) reaches a session's first message labelled with its writer (A2-5), and the person's launch is refused if the task changed after she read it (call 11).
- **Another user of the machine** sees the cloud brief in the process list for a few seconds (F-9) and nothing else; the config is 0600 in a 0700 folder (call 28), and a fake server on a loopback port cannot prove the hash (call 5).

### If the server is compromised

- An attacker with the server sends `start` and `say` frames for any task to every connected runner: prompt injection into agents on her machine, with what her runner's config allows.
- What bounds it: the runner's config (projects, folders, agents, modes, session limit), the refusals above, the fixed denies, no bypass flag and no text as a flag (call 14), no launch on reconnect (call 9), and one log line per start on the machine (call 27).
- What she does: stop the runner (`systemctl --user stop`, or end the process), revoke the machine, and read the start log.
- The runner has no operation that reads a file and sends it; an injected agent could still read a file and say it in a reply, which is the residual risk of running any agent on a server's instructions, and why the defaults are `default` mode and two sessions.
- The store's keys let an attacker pose as the server to her runners (call 5); with the server already theirs, that adds nothing; but `kR` is a fixed value sent to whoever proves `kS`, so an attacker who holds the endpoint once can pose as that runner afterwards, and after a compromise she revokes each machine and registers it again (`recheck2` m-b).

## 6. Testing

### The automated suite: fake agents, no network, no socket

- **Fake agents in `ts/tests/fixtures/`.**
  `fake-claude.ts` and `fake-codex.ts` are Bun scripts run as the configured executable, `[process.execPath, <path>]`, since `bun` need not be on `PATH` (`tests/e2e/binary.test.ts:11` does the same; `build-review` W0-2).
  knip learns them as entries (`"tests/fixtures/*.ts"` in `knip.json`'s `entry`, wave 0), since they are run, not imported.
  Each writes its argument list, the names (never the values) of its environment variables, and whether `LODGE_TOKEN` equals a value the test gives, to the JSON file named in `FAKE_AGENT_RECORD`.
  `fake-claude.ts` speaks stream-json in print mode: it reads JSON lines on standard input and answers each user message with an `assistant` event and a `result` event whose text the test scripts in `FAKE_AGENT_SCRIPT`, can split a line across writes and write a 300 KiB line, and exits by itself when its standard input closes.
  With `--cloud=<text>` it checks `process.stdout.isTTY`, prints the three lines of cloud:307 with ANSI colour codes (or the trust question, or nothing, as scripted), and exits; with `-p --cloud <id> --output-format json -- <text>` it prints `{"ok":true,"session_id":…,"url":…}` (cloud:309); an argument starting with `-` in a place the real parser would read as an option is recorded as refused.
  Every wait inside a fake is capped at 1 second, well below Bun's default 5-second test timeout.
  The fake's event shapes are the planner's expectation of stream-json, held in the fake as the one place K3 corrects.
- **Children never outlive a test.** A helper in `tests/fixtures/children.ts` records every PID a test's spawner starts and kills each group in `afterEach` (`build-review` L-2).
- **The WebSocket without a socket.**
  The hub (H2) and the daemon (D) talk through `Link` and `LinkEvents` (`core`), joined in tests by `linkPair()`, two in-memory ends.
  The glue in `api/serve.ts` is tested as `tests/api/serve.test.ts` tests `listen` today: `spyOn(Bun, "serve")` captures `fetch` and `websocket`; the test calls `fetch` with a fake `server.upgrade` and drives `open`, `message`, and `close` with a fake socket whose `send` can return -1.
  `runner/websocket-link.ts` is tested by replacing `globalThis.WebSocket` with a recording class for the test, checking the URL, the two headers, and that no token is in the URL or a header.
  So no test opens a socket (precedent `tests/api/serve.test.ts`); the header arriving through a real socket is K2's alone (`build-review` N-5).
- **Time** through `Clock` and `Timers`, so ping, drop, backoff, the 10-second kill, and the 60-second cloud timeout run without waiting.
- **The pseudo-terminal.** `Spawner.terminal` is the only use of `Bun.Terminal`; cloud tests use a fake spawner that replays scripted output, and one test runs `fake-claude.ts --cloud=…` through the real terminal to see `isTTY` true, closing the terminal in a `finally` (a pseudo-terminal is not a socket; `build-review` L-1).
- **Secrets absent.** Every slice that handles a token has a test that captures all log output and every recorded argument list and finds neither the token nor the brief.

### Coordinator checks (real binaries, once per path)

The author allowed the coordinator to run the real `claude` and `codex` for these (the coordinator's message, 2026-11-28); the automated suite never runs them.
Each outcome goes into the merge notes, and a failed check is a fix round on its slice.

Fences for every check (`spec-review`, "K1 to K6"):
- `XDG_CONFIG_HOME` and the server's store in a fresh scratch folder, so a wrong `configPath` cannot write into her real `~/.config`;
- a synthetic project with made-up text, never one of her projects;
- a machine registered for the check and revoked after, and every session token checked refused after;
- every command under `timeout`;
- `ps -eo pid,pgid,args` before and after, showing no `claude`, `codex`, or `lodge runner` left behind;
- no `LODGE_TOKEN` of a real server in the environment.

The checks:
- **K1 · Compiled binary, fake agent.** `bun run build`; `dist/lodge runner --help`; a cloud start through `Bun.Terminal` inside the compiled binary with `fake-claude.ts`. Fence: run from the scratch folder, `FAKE_AGENT_RECORD` inside it.
- **K2 · Real socket, loopback.** `lodge server serve` on `127.0.0.1`, register a machine, `lodge runner serve`; check that `Lodge-Machine` and `Lodge-Nonce` arrive and no token does, that a wrong proof on either side closes the link, that an upgrade with her cookie and no headers gets nothing, that a fake server on another port is refused by the runner, and that revoking the machine closes the link within 90 seconds. Fence: bind `127.0.0.1` only, checked with `ss -ltnp`; finish setup before the runner connects.
- **K3 · Real `claude`, local path.** With the server of K2 and a synthetic task assigned to her: launch a session with a brief asking for a one-word reply and no tool use; one message from her through the page's reply form reaches the session and its reply comes back as a thread message; the session's Stop hook (step 2 slice F) reports to the local server; stop it and see the token refused. During the run `ps -eo args` shows neither the token nor the brief. Settle: whether `--verbose` is needed, the `--disallowedTools` form and whether it parses, whether `-p` asks for trust, the fake's event shapes, whether read tools need approval in `default` mode, whether print mode starts a project's `.mcp.json` servers without asking, whether `acceptEdits` approves a `mv` or `cp` into a denied path, the form of an absolute path in a permission rule (`//path` or `/path`), and whether `acceptEdits` approves an `Edit` outside the working folder, and whether `claude -p --input-format stream-json` exits when its standard input closes (a runner killed by SIGKILL leaves its detached children otherwise). Fence: a fresh `git init` scratch repository with no remote as the only mapped folder; mode `default`; `timeout 300`; costs a little subscription usage.
- **K4 · Real `codex`, local path.** The same four steps with the Codex agent and `--sandbox read-only` passed explicitly; settle the argument table, the thread-ID pattern, and whether `workspace-write` can keep the four deny paths unwritable. Fence: as K3, in its own scratch repository.
- **K5 · Real cloud path.** In a folder already trusted by hand, start a cloud session with a brief, send one follow-up, and read the Stop hook's report on the server; settle the `--cloud=<prompt>` and `--` forms, a leading `-` text against the real parser, whether the hook's `session_id` equals the printed ID, whether `last_assistant_message` is there, and which variable marks a cloud session, and whether the start runs the folder's local hooks before handing off. Fence: a throwaway GitHub repository with one synthetic file (`claude --cloud` uploads a folder without a GitHub remote as a bundle, cloud:43), a dedicated test environment whose network lists only the Funnel name, a dedicated lodge test project whose token is revoked and whose secret is deleted after, setup finished before the Funnel opens and the Funnel closed after, and the cloud session archived after.
- **K6 · Over the Funnel.** K2's connect and one K3 message with the server behind Tailscale Funnel (`wss://`), one machine of hers to another. Fence: the test project and a machine revoked after; before connecting, an upgrade with no headers, with a token in the URL, and with a wrong proof, from outside, each get nothing.

## 7. Global constraints for every slice

- Test first: each listed test is written and seen failing before its code (`CLAUDE.md`).
- `bun run check` in `ts/` passes: Biome, `tsc`, depcruise, knip, and `bun test` (`ts/package.json:16`).
- Modules stay under 300 lines; the splits are named in the slices (`runner/daemon.ts` and `runner/sessions.ts`; `api/runner-hub.ts` and `api/runner-socket.ts`; `app/dispatch.ts` and `app/dispatch-tree.ts`; `app/threads.ts` and `app/thread-publish.ts` if needed), and a module that would pass the limit is split in the slice, never by raising it.
- Every export has a reader in a test or an entry, or knip fails; tests import `runner` only through `#runner` (`.dependency-cruiser.cjs:33-38`), so each runner slice adds its exports to `runner/index.ts`.
- No test opens a socket, runs the real `claude` or `codex`, or reaches the network (section 6).
- No token, brief, or message body in a log line, an argument (beyond the cloud forms of call 14), or a file (section 5).
- Event kinds are listed by exact name in `WORK_ITEM_EVENTS` (project events) or handled in `applyAccountEvent` (server-level), never start with `session-` (the browser sign-in's) or `task-` (slice A's), and none moves `heads.rev`; each slice adding one adds a test that such an event between a record read and its publish rejects nothing, after the pattern of `tests/store/task-seams.test.ts` (the coordinator's ruling 5).
- Every new command is a verb of `lodge runner` (call 29) or of an existing group; every new error text is one sentence naming what to do.

## 8. Slices in waves

No slice depends on another slice of its own wave; slices of one wave touch different files apart from one-line registrations in a front door (`index.ts`), `WORK_ITEM_EVENTS`, `rebuild`'s list, `ts/package.json`, and appending one migration, which the merge renumbers in wave order and whose pins it moves (M2-3).
Local sessions are complete at the end of wave 5; cloud sessions are wave 6.

| Wave | Slices | Needs |
|---|---|---|
| 0 | coordinator: package and rules | F-1, F-2 as decided |
| 1 | P protocol and proofs, M machines | wave 0; step 2 merged |
| 2 | L local Claude agent, R runner config and registration, S start items in the waiting list, G placements and `mayStart` | wave 1 |
| 3 | H1 dispatch, H2 runner hub and socket, D daemon, X Codex agent | wave 2 |
| 4 | O operations, wiring, and the page's session forms | wave 3 |
| 5 | T relay and the reply form, W `lodge runner serve` | wave 4 |
| 6 | C1 cloud start and follow-up, C2 cloud identity and reports | wave 5 |

### Wave 0 (coordinator, no builder)

- `ts/tests/structure/table.ts` gains `runner: ["app", "core"]` and `runner` in `main`'s list; `ts/tests/structure/table.test.ts`'s literal pin (`:5-14`) gains the same.
- `ts/package.json` `imports` gains `"#runner": "./src/runner/index.ts"`; `ts/src/runner/index.ts` is created empty and stays empty until wave 2 (an export with no reader fails knip); `#runner` and `src/runner/index.ts` join `confinedTree` (`tests/structure/imports.test.ts:103-117`).
- `ts/knip.json` `entry` gains `"tests/fixtures/*.ts"` (fake agents are run, not imported).
- Rules, test-first as plant tests beside the existing ones (`tests/structure/calls.test.ts:132-170`, `:194-209`, `imports.test.ts:76-79`, `:103-123`), each with a refused case in `src/runner/daemon.ts` and an allowed case in the one module:
  - spawning (`Bun.spawn`, `spawnSync`, `$`): `pkg !== "git" && path !== "src/runner/spawn.ts"` (`calls.ts:160`);
  - `Bun.Terminal` and the `terminal` option of `Bun.spawn`, a new rule: allowed only in `src/runner/spawn.ts`;
  - file reading and writing: allowed in `src/runner/config-file.ts` beside `git` and `cli` (`calls.ts:162`, `:192-201`, and the `writes` set `:52-71` for `mkdirSync`, `openSync`, `renameSync`);
  - `new WebSocket` in `runner`: only in `src/runner/websocket-link.ts`;
  - depcruise `pathNot`s: `^src/(?:git/|runner/spawn\.ts$)` for `node:child_process`, `^src/(?:git/|cli/|runner/config-file\.ts$)` for `node:fs` (`.dependency-cruiser.cjs:78`, `:90`);
  - the tripwire: the string literals `"sh"`, `"bash"`, and `"-c"` refused in `src/runner/`.
- Done: `bun run check` passes; for the new refusals (`Bun.Terminal`, `new WebSocket` in `runner`, the literals) the refused case fails on the old rules, and for spawning and file access, which the old rules already refuse everywhere in `runner`, the allowed case in `spawn.ts` and `config-file.ts` fails on the old rules; each passes on the new ones (`build-review` W0-1, `recheck` m10).

### Wave 1

#### P · Protocol, modes, timers, and proofs

Files: `ts/src/core/runner-messages.ts` (new), `ts/src/core/runner-modes.ts` (new), `ts/src/core/timers.ts` (new), `ts/src/core/runner-proof.ts` (new), `ts/src/app/runner-hub.ts` (new, ports only), one line each in `ts/src/core/index.ts` and `ts/src/app/index.ts`; tests `ts/tests/core/runner-messages.test.ts`, `ts/tests/core/runner-modes.test.ts`, `ts/tests/core/runner-proof.test.ts`.
Consumes: `PROJECT_NAME` (`ts/src/app/project-name.ts:1`) for names, its pattern repeated in `core` if `core` may not import `app` (it may not; the merge keeps one definition by moving it to `core`); `isWorkItemId` (`ts/src/core/work-items.ts`) for `k-` and `r-`; `@noble/hashes`, which only `core` may import among the pure packages (`CORE_NPM`, `ts/tests/structure/table.ts:11`; `.dependency-cruiser.cjs:70-74` refuses it in `app`; `recheck` NI1).
Produces, verbatim:

```ts
// core/runner-modes.ts
export type AgentKind = "claude-code" | "codex" | "cloud";
export const MODES: Readonly<Record<AgentKind, readonly string[]>>;   // narrow to wide: claude-code [default, acceptEdits]; codex [read-only, workspace-write]; cloud []
export function modeRank(kind: AgentKind, mode: string): number | null;   // null when not in MODES; never a rank
export const MAX_DEPTH = 2;

// core/runner-messages.ts
export const FRAME_LIMIT = 2 * 1024 * 1024;
export const BRIEF_LIMIT = 1024 * 1024;
export const CLOUD_ARGUMENT_LIMIT = 120 * 1024;   // UTF-8 bytes of the whole `--cloud=` argument
export const CLOUD_ID = /^session_[A-Za-z0-9]{1,64}$/;
export type Refusal =
  | "malformed" | "unknown-project" | "folder-mismatch" | "agent-off" | "mode-off" | "depth"
  | "busy" | "limit" | "untrusted-folder" | "no-cloud-id" | "brief-too-long";
export interface Start {
  readonly type: "start";
  readonly session: string;
  readonly project: string;
  readonly task: string;
  readonly agent: AgentKind;
  readonly brief: string;
  readonly token: string | null;
  readonly mode: string;              // the mode the runner reported for this kind; "" for cloud
  readonly starter: string;           // "person" or an r- ID
  readonly root: string;              // k- ID
  readonly depth: number;
}
export type ToRunner =
  | { readonly type: "challenge"; readonly proof: string }
  | { readonly type: "welcome"; readonly machine: string; readonly live: readonly string[] }
  | Start
  | { readonly type: "say"; readonly session: string; readonly upTo: number; readonly text: string; readonly cloud: string | null }
  | { readonly type: "stop"; readonly session: string }
  | { readonly type: "ping" };
export type FromRunner =
  | { readonly type: "hello"; readonly version: string; readonly live: readonly string[];
      readonly agents: Readonly<Partial<Record<AgentKind, string>>>; readonly key: string }
  | { readonly type: "started"; readonly session: string; readonly mode: string; readonly cloud: string | null }
  | { readonly type: "refused"; readonly session: string; readonly reason: Refusal }
  | { readonly type: "reply"; readonly session: string; readonly text: string }
  | { readonly type: "relayed"; readonly session: string; readonly upTo: number }
  | { readonly type: "exited"; readonly session: string; readonly code: number | null }
  | { readonly type: "pong" };
export type Parsed<T> = { readonly kind: "parsed"; readonly message: T } | { readonly kind: "refused"; readonly why: string };
export function parseToRunner(text: string): Parsed<ToRunner>;
export function parseFromRunner(text: string): Parsed<FromRunner>;
export function frame(message: ToRunner | FromRunner): string;
export interface Link {
  send(text: string): boolean;        // false: the link is closed or dropped the frame
  close(code: number, reason: string): void;
}
export interface LinkEvents {
  message(text: string): void;
  closed(code: number, reason: string): void;
}

// core/timers.ts
export interface Timers {
  every(ms: number, run: () => void): () => void;
  after(ms: number, run: () => void): () => void;
}

// core/runner-proof.ts
export function serverKey(token: string): string;          // hex SHA-256 of "lodge server key:" + token
export function runnerKey(token: string): string;          // hex SHA-256 of "lodge runner key:" + token
export function keyCheck(runnerKeyHex: string): string;    // hex SHA-256 of the runner key's hex text, as the server stores it
export function proof(keyHex: string, text: string): string;   // hex HMAC-SHA-256 keyed by the key's hex text
export function sameText(a: string, b: string): boolean;   // constant time

// app/runner-hub.ts
export interface OnlineMachine {
  readonly id: string;
  readonly person: string;
  readonly label: string;
  readonly live: number;
  readonly agents: Readonly<Partial<Record<AgentKind, string>>>;   // kind to mode, from `hello`
}
export type StartAnswer =
  | { readonly kind: "started"; readonly mode: string; readonly cloud: string | null }
  | { readonly kind: "refused"; readonly reason: Refusal }
  | { readonly kind: "lost" };
export interface RunnerHub {
  online(person: string): readonly OnlineMachine[];
  start(machine: string, start: Start): Promise<StartAnswer>;
  say(machine: string, session: string, upTo: number, text: string, cloud: string | null): boolean;   // records the machine for the cloud `relayed` check
  stop(machine: string, session: string): boolean;
}
export interface HubEvents {                       // what the hub reports; H1 implements it, T wraps `welcome`
  welcome(machine: string, live: readonly string[]): Promise<readonly string[]>;   // answers the live list for `welcome`; ends local placements missing from `live`
  placedOn(machine: string, session: string): Promise<boolean>;                   // the frame check of call 21 for local placements
  reply(machine: string, session: string, text: string): Promise<void>;
  relayed(machine: string, session: string, upTo: number): Promise<void>;
  exited(machine: string, session: string, code: number | null): Promise<void>;
  lost(machine: string): Promise<void>;
}
```

Tests first: each message round-trips through `frame` and its parser; each of these is refused with a reason naming the field: an unknown `type`, an unknown field, a missing field, a wrong type, a malformed ID, a text over `FRAME_LIMIT`, a brief over its limit, an empty brief or `say` text, a `cloud` start with a token, a local start without one, a depth outside 0 to `MAX_DEPTH`, a `say` or `started` whose `cloud` does not match `CLOUD_ID` (a value with a newline or a leading `-` included), a `hello` key that is not 64 hex characters, a `hello` whose `agents` gives a local kind a mode outside `MODES` or gives `cloud` anything but `""` (`recheck2` m-f); non-JSON is refused; `modeRank` orders each kind's modes and answers null for a mode outside `MODES`; `serverKey`, `runnerKey`, `keyCheck`, and `proof` match the vector below, and differ from each other for one token.
Every hash and HMAC is over the UTF-8 bytes of its text, and a key enters `keyCheck` and `proof` as its lowercase hex text (call 5; `recheck2` m-a).
The vector, for the token `lodgem_testvector`, computed with Python's `hashlib` and `hmac` under that reading, and pinned literally in P's test and in M's:
- `serverKey` = `1127704d04d363821f861ed6154be4a224b10d394b432f2598424ebcfffcf398`;
- `runnerKey` = `427f06bfc28e129eae0b0ce7590af9d99407674cc1ae3eeedd8fdfba34b9270a`;
- `keyCheck(runnerKey)` = `5e6f3b47e903f0f65341039849765545a897c3f0c021768309389b91597700bf`;
- `proof(serverKey, "AAAA")` = `1e9c429fea759a15cff2992586306efea987dfcdbf36cc58d54465a8961feb07`.

Done: the parsers accept exactly the union above and nothing else, and the four key functions match the vector.

#### M · Machines

Files: `ts/src/app/accounts.ts` (port additions), `ts/src/app/machines.ts` (new), `ts/src/store/accounts.ts`, `ts/src/store/account-events.ts` (cases `machine-code-issued`, `machine-registered`, `machine-revoked`), `ts/src/store/schema.ts` (one migration: `machine_codes`, `machines`), `ts/src/store/events.ts` (`rebuild`'s list), `ts/src/api/machines.ts` (new: `isMachineOperation`, `machineOperation`, and the public `machine-register`), one line in `ts/src/api/person.ts` (one `machineOperation` call, as A did with `isTaskOperation`, `ts/src/api/operations.ts:93`), the public route as a branch in `ts/src/api/http.ts` before the refusal of unauthenticated calls (`:51-56`), `ts/src/api/page.html` and `ts/src/api/page.js` (a "Machines" section: label field, "Get a code", the list with "Revoke"); tests `ts/tests/app/machines.test.ts`, `ts/tests/store/machines.test.ts`, `ts/tests/api/machines.test.ts`, the pins in `ts/tests/store/database.test.ts`, and `ts/tests/app/fakes.ts`.
Consumes: the setup code's form (`ts/src/api/setup.ts:18-36`), `hashSecret` (`ts/src/api/tokens.ts:6-8`, hex SHA-256), the person-only guard (`ts/src/api/person.ts`), `ServerSetup.person`; not P, which is in the same wave (`recheck` NI2).
Produces, verbatim:

```ts
// app/accounts.ts additions
export interface Machine {
  readonly id: string;          // m-xxxxxx
  readonly person: string;
  readonly label: string;
  readonly registered: string;
  readonly revoked: string | null;
}
export interface MachineKeys { readonly server: string; readonly check: string }   // hex; the runner key's hash, never the runner key
// on Accounts:
issueMachineCode(hash: string, label: string, expires: string): Promise<void>;
spendMachineCode(hash: string, now: string): Promise<{ readonly label: string } | null>;
addMachine(machine: Machine, keys: MachineKeys): Promise<void>;
machineKeys(id: string): Promise<{ readonly machine: Machine; readonly keys: MachineKeys } | null>;   // null when unknown or revoked
revokeMachine(id: string): Promise<boolean>;
machines(): Promise<readonly Machine[]>;

// app/machines.ts
export type Hash = (text: string) => string;   // api's hashSecret
export function machineCode(accounts: Accounts, clock: Clock, random: (bytes: number) => Uint8Array, hash: Hash, label: string): Promise<string>;
export function registerMachine(accounts: Accounts, clock: Clock, random: (bytes: number) => Uint8Array, hash: Hash, code: string):
  Promise<{ readonly machine: Machine; readonly token: string } | null>;
```

`registerMachine` stores `server = hash("lodge server key:" + token)` and `check = hash(hash("lodge runner key:" + token))` and keeps no form of the token itself (call 5).
Operations: person-only `machine-code {label}` answering `{code, expires}`, `machines {}` answering the list, `machine-revoke {machine}`; public `machine-register {code}` answering `{machine, token}`, or 401 with one sentence for an unknown, spent, or expired code.
The machine events are account-level (project `""`, as the setup events), so they move no project's head; a test pins that.
Tests first: a code works once and not after 15 minutes; a newer code supersedes an older one (as `account-events.ts` does for setup codes); the stored keys equal P's vector for the token `lodgem_testvector`, written literally in M's test, and no column holds the token or the runner key; `authenticate` refuses a machine token on every operation in `tests/api/operation-cases.ts` (401); a revoked machine gives `machineKeys` null; the person-only operations refuse an agent token and a cross-origin request; `rebuild` restores both tables.
Done: on the minimal page the person gets a code, and the machine is listed after `machine-register`.

### Wave 2

#### L · Spawning and the local Claude Code agent

Files: `ts/src/runner/spawn.ts` (new, the one spawning module), `ts/src/runner/agents.ts` (new, the table of agent kinds), `ts/src/runner/agent-claude.ts` (new), `ts/src/runner/stream-json.ts` (new), `ts/src/runner/lines.ts` (new: line splitting and escape stripping), `ts/src/runner/index.ts` (its exports; the merge unions it with R's), `ts/tests/fixtures/fake-claude.ts` and `ts/tests/fixtures/children.ts` (new); tests `ts/tests/runner/agent-claude.test.ts`, `ts/tests/runner/stream-json.test.ts`, `ts/tests/runner/lines.test.ts`, `ts/tests/runner/spawn.test.ts`.
Consumes: P's `AgentKind`, `MODES`, and `Timers`.
Produces, verbatim:

```ts
// runner/spawn.ts
export interface Child {
  write(line: string): void;          // one line to standard input; after exit, ignored and logged by kind
  endInput(): void;
  lines(): AsyncIterable<string>;     // standard output by line; a last line without newline at exit is dropped
  readonly exited: Promise<number | null>;
  stop(): Promise<void>;              // SIGTERM to the group, SIGKILL after 10 s on the injected timer
}
export interface Spawner {
  pipe(argv: readonly string[], cwd: string, env: Readonly<Record<string, string>>): Child;
  terminal(argv: readonly string[], cwd: string, env: Readonly<Record<string, string>>): Child;   // closes the terminal when the child exits or stops
}
export function bunSpawner(timers: Timers, log: (line: string) => void): Spawner;   // detached: true; signals by process.kill(-pid, …)

// runner/lines.ts
export function splitLines(): (chunk: string) => readonly string[];   // \r\n and \n; keeps a partial line until the next chunk
export function plain(line: string): string;                          // strips ANSI CSI and OSC sequences

// runner/agents.ts
export interface AgentSession {
  say(text: string): Promise<void>;   // queued while a turn runs
  replies(): AsyncIterable<string>;   // one final text per turn
  readonly exited: Promise<number | null>;
  stop(): Promise<void>;
}
export interface LocalStart {
  readonly executable: readonly string[];   // from the runner's config
  readonly folder: string;
  readonly prompt: string;                  // lodge line and brief
  readonly session: string;
  readonly token: string;
  readonly mode: string;                    // from the agent's allow-list
  readonly configFolder: string;            // the folder of configPath, absolute, denied to Edit, Write, and Read
  readonly claudeFolder: string;            // the absolute ~/.claude, denied to Edit and Write
}
export type LocalAgent = (spawner: Spawner, start: LocalStart, env: Readonly<Record<string, string | undefined>>) => AgentSession;
export const LOCAL_AGENTS: Readonly<Record<"claude-code" | "codex", LocalAgent>>;
export const DENIED_WRITES: readonly string[];                        // .claude/**, .git/**, .lodge.toml, .codex/**, .mcp.json
export function deniedTools(configFolder: string, claudeFolder: string): readonly string[];  // Edit and Write on DENIED_WRITES and claudeFolder, Edit, Write, and Read on configFolder
export function absoluteRule(path: string): string;   // an absolute path in a permission rule's form; the planner's `//` prefix until K3 settles it
export function sessionEnv(base: Readonly<Record<string, string | undefined>>, session: string, token: string): Readonly<Record<string, string>>;
export function lodgeLine(session: string, task: string, kind: "start" | "message"): string;

// runner/stream-json.ts
export type StreamEvent = { readonly kind: "result"; readonly text: string } | { readonly kind: "other" };
export function streamEvent(line: string): StreamEvent;
export function userMessage(text: string): string;                    // one JSON line
```

`claude-code` spawns `[...executable, "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--permission-mode", mode, "--disallowedTools", ...deniedTools(configFolder, claudeFolder)]` and nothing else, writes the prompt as the first user message, and yields each `result` text; `sessionEnv` copies the runner's environment, removes its `LODGE_TOKEN` and `LODGE_SESSION`, and sets the session's.
The `codex` row is a stub refusing with `agent-off` until X.
Tests first: the fake records exactly that argument list; the token is in the fake's environment and in neither its arguments nor the captured log; the prompt arrives as the first standard-input line and in no argument; two `say`s during one turn are answered in order; a reply split across two chunks; a 300 KiB line; an exit with half a line (dropped, no crash); `write` after exit ignored; `stop` ends the fake's group (fake timer for the kill); a malformed line is `other`; the recorded `--disallowedTools` list holds `Edit` and `Write` for each of `DENIED_WRITES`, `Edit`, `Write`, and `Read` for the config folder, and `Edit` and `Write` for the Claude Code folder, both absolute paths in the literal form `absoluteRule` gives, written out in the test (`recheck2` m-e); a mode outside `MODES` is refused before spawning; `plain` strips the colour codes of a recorded terminal line.
Done: a fake session runs a prompt and two messages through `LOCAL_AGENTS["claude-code"]` and `bunSpawner`, and no child is left after the test.

#### R · Runner config, registration, and the command

Files: `ts/src/runner/config-file.ts` (new, the one file-access module), `ts/src/runner/config.ts` (new), `ts/src/runner/register.ts` (new), `ts/src/runner/command.ts` (new: `lodge runner register|add-project|list|--help`), its exports in `ts/src/runner/index.ts`, `ts/src/main.ts` (`argv[0] === "runner"` beside `server`, and the `RunnerIo` it passes, with the `folderSettings` adapter); tests `ts/tests/runner/config.test.ts`, `ts/tests/runner/config-file.test.ts`, `ts/tests/runner/register.test.ts`, `ts/tests/runner/command.test.ts`, `ts/tests/e2e/runner-help.test.ts`.
Consumes: P's `AgentKind` and `MODES` (`core`, wave 1; `recheck` NI2), M's `machine-register` wire form, the `Lodge-Version` rule (`ts/src/cli/client.ts:34`).
Produces, verbatim:

```ts
// runner/config.ts
export interface RunnerConfig {
  readonly server: string;                 // https://…, or http:// to loopback only
  readonly machine: string;                // m-xxxxxx
  readonly token: string;                  // lodgem_…
  readonly projects: Readonly<Record<string, readonly string[]>>;   // project → absolute folders
  readonly agents: Readonly<Partial<Record<AgentKind, { readonly executable: readonly string[]; readonly mode: string }>>>;
  readonly limit: number;                  // default 2
}
export function parseConfig(text: string): RunnerConfig;   // throws RunnerError naming the key
export function configPath(env: Readonly<Record<string, string | undefined>>, home: string): string;
export type FolderSettings = (folder: string) => Promise<{ readonly server: string; readonly project: string } | null>;   // a folder's `.lodge.toml`

// runner/config-file.ts
export function readConfig(path: string): RunnerConfig;    // refuses mode beyond 0600 or another owner
export function writeConfig(path: string, config: RunnerConfig): void;   // folder 0700, temporary file opened 0600 with "wx", then renamed
export function isFolder(path: string): boolean;

// runner/command.ts
export function runnerCommand(argv: readonly string[], io: RunnerIo): Promise<number>;
export interface RunnerIo {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly home: string;
  readonly fetch: typeof fetch;
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  readonly folderSettings: FolderSettings;   // built in main.ts over cli's settings reader; any CliError or unreadable file answers null
}
```

`register <server-url> <code>` refuses an `http://` URL other than loopback, sends `{code}` with `redirect: "error"`, checks `Lodge-Version`, and writes the config with the token, never printing it; `add-project <project> <folder>` checks `isFolder`, adds it, and prints that sessions started there run the folder's Claude Code settings and hooks unattended (call 13); `list` prints server, machine, projects, and agents, never the token; `--help` lists the verbs.
Tests first: `parseConfig` refuses an `http://` non-loopback URL, an unknown key, a mode outside `MODES`, and a relative folder; `readConfig` refuses mode 0644 with a sentence naming `chmod 600`, and a file of another owner; `writeConfig` leaves 0700 and 0600 (in a temporary folder) and no temporary file behind; `register` sends exactly `{code}`, refuses a redirect, and stores the token; no output line holds the token; a version mismatch names both versions; `lodge runner --help` through the binary's entry prints the verbs; the `folderSettings` adapter answers null for a folder without `.lodge.toml` and for a malformed one, and the server and project for a good one.
Done: `register`, `add-project`, and `list` work against a faked `fetch`.

#### S · Start items in the waiting list

Files: `ts/src/app/start-items.ts` (new: the events, reads, and collectors), `ts/src/store/start-items.ts` (new: projection `start_items` and `applyStartItemEvent`), one migration in `ts/src/store/schema.ts`, one entry per kind in `WORK_ITEM_EVENTS` and one in `rebuild`'s list (`ts/src/store/events.ts`), `ts/src/app/waiting-across.ts` (two `WaitingKind` values `START` and `STARTED`, their union members, collectors, and `key` cases), `ts/src/api/start-items.ts` (new: person-only `start-dismiss {project, item}` and `start-confirm {project, item}`), one line in `ts/src/api/person.ts`; tests `ts/tests/app/start-items.test.ts`, `ts/tests/store/start-items.test.ts`, `ts/tests/api/start-items.test.ts`, additions to `ts/tests/app/waiting-across.test.ts`, and the pins in `ts/tests/store/database.test.ts`.
Consumes: M2-2, M2-5; P's `AgentKind`.
Produces, verbatim:

```ts
// app/start-items.ts
export type StartWaitReason = "no-runner" | "held";
export interface StartItem {
  readonly id: string;                // the seq of its run-start-waiting or run-start-flagged event, as text
  readonly kind: "start" | "started";
  readonly task: string;
  readonly agent: AgentKind;
  readonly starter: string;           // "person" or an r- ID
  readonly root: string;              // the root task of the asking chain (call 8)
  readonly session: string | null;    // the started session, for "started"
  readonly reason: StartWaitReason | null;   // for "start"
  readonly at: string;
}
export interface StartItems {
  wait(project: string, item: Omit<StartItem, "id" | "kind" | "session" | "at">): Promise<string>;   // event run-start-waiting
  flag(project: string, task: string, agent: AgentKind, starter: string, root: string, session: string): Promise<string>;   // event run-start-flagged
  close(project: string, id: string, how: "launched" | "dismissed" | "confirmed" | "stopped" | "ended"): Promise<boolean>;   // event run-start-closed
  open(project: string): Promise<readonly StartItem[]>;
  byStarter(project: string, starter: string): Promise<readonly StartItem[]>;
}
```

Event kinds `run-start-waiting`, `run-start-flagged`, `run-start-closed`, all in `WORK_ITEM_EVENTS`.
A `start` item shows the task's title and step, the agent, the starter, and the reason; a `started` item shows the same and the session, as done and not yet confirmed (the author's ruling of 10:48).
Tests first: each kind appears in the cross-project list for the assignee only; an item keeps its root; `start-dismiss` and `start-confirm` close an item once, and refuse an agent token and a cross-origin request; a closed item leaves the list; `rebuild` restores the table; the events move no head.
Done: a `start` and a `started` item, written through the port, are answered by `waiting-across` and closed through the operations; the page draws waiting items generically (`ts/src/api/page.js:182`), so S edits no page file, and the buttons are O's.

#### G · Placements, `mayStart`, and the fixed limits

Files: `ts/src/app/placements.ts` (new), `ts/src/app/start-rules.ts` (new: `mayStart`'s step 4 body, the limits, and the port of the project setting `starts`), `ts/src/store/starts-settings.ts` (new), the file where B put `mayStart` (named by the preflight; G moves its body to `start-rules.ts` and leaves the name), `ts/src/store/placements.ts` (new: projection `placements` and `applyPlacementEvent`, and liveness read from step 2's `runs`), one migration, entries in `WORK_ITEM_EVENTS` and `rebuild`'s list; tests `ts/tests/app/start-rules.test.ts`, `ts/tests/app/placements.test.ts`, `ts/tests/store/placements.test.ts`, the pins in `ts/tests/store/database.test.ts`.
Consumes: A2-1, A2-2 (a run's end, for liveness; `recheck` NI6), A2-3, M2-1, M2-2; P's `AgentKind`, `MODES`, `modeRank`, `MAX_DEPTH`, `OnlineMachine`, and `RunnerHub.online`.
Produces, verbatim:

```ts
// app/placements.ts
export interface Placement {
  readonly session: string;
  readonly task: string;
  readonly machine: string;
  readonly kind: AgentKind;
  readonly mode: string;                // as the runner reported it in `started`; "" for cloud
  readonly cloud: string | null;        // Claude Code's session ID, cloud only
  readonly thread: string;              // the session's conversation thread
  readonly relayed: number;             // cursor (event seq) of the last relayed message, 0 for none
  readonly starter: string;             // "person" or an r- ID
  readonly parent: string | null;
  readonly root: string;                // the task of the person's start at the top of the chain
  readonly depth: number;
}
export interface Placements {
  place(project: string, placement: Placement): Promise<void>;                     // event run-placed
  started(project: string, session: string, mode: string, cloud: string | null): Promise<void>;   // event run-placement-started
  relayedUpTo(project: string, session: string, upTo: number): Promise<void>;      // event run-relayed
  ofSession(project: string, session: string): Promise<(Placement & { readonly live: boolean }) | null>;
  ofThread(project: string, thread: string): Promise<Placement | null>;            // live only
  liveOn(machine: string): Promise<readonly { readonly project: string; readonly placement: Placement }[]>;
  ofCloud(project: string, cloud: string): Promise<Placement | null>;              // live only
  liveCloud(): Promise<readonly { readonly project: string; readonly placement: Placement }[]>;   // every live cloud placement, for T's resend
  below(project: string, session: string): Promise<readonly Placement[]>;          // every live descendant
  counts(project: string, root: string): Promise<{ readonly live: number; readonly total: number }>;
}

// app/start-rules.ts
export const MAX_LIVE_PER_ROOT = 4;
export const MAX_TOTAL_PER_ROOT = 10;
export type StartsSetting = "at-once" | "held";
export interface StartsSettings {
  get(project: string): Promise<StartsSetting>;                                     // "at-once" when never set
  set(project: string, value: StartsSetting): Promise<void>;                        // event run-starts-setting
}
export interface StartContext {
  readonly placements: Placements;
  readonly tasks: { show(id: string): Promise<TaskShown> };
  readonly starts: StartsSettings;
  readonly online: (person: string) => readonly OnlineMachine[];
}
export type StartVerdict =
  | { readonly kind: "allowed"; readonly starter: string; readonly parent: string | null; readonly root: string; readonly depth: number;
      readonly machine: string | null;  // a session's own placement machine when online with the kind; else an online runner of the assignee with the kind; null when none
      readonly mode: string;            // that runner's mode for the kind; "" for cloud or no runner
      readonly flag: boolean;           // a session's start, shown to her as started
      readonly hold: boolean }          // waits for her (call 7, call 9)
  | { readonly kind: "refused"; readonly why: string };
export type MayStart = (actor: Actor, task: Task, agent: AgentKind) => Promise<StartVerdict>;   // step 2's shape (A2-3)
export function startRules(context: StartContext, project: string): MayStart;
```

`mayStart` answers:
- the person: any kind, `flag: false`, `hold: false`, depth 0, root the task itself;
- a session actor (A2-1) whose placement is live, on its own task or a child it created (`ownTask`), at depth below `MAX_DEPTH` and under both counts of its root: `flag: true`; the machine is its own placement's machine when that runner is online, is the assignee's, and has the kind, else any online runner of the assignee with the kind; `hold: false` only when the kind is its own placement's kind, the machine is its own placement's machine, both modes have a rank and the target's is not above its own, and the project's `starts` is `at-once`; `hold: true` otherwise, for `cloud` always (`recheck` NB1, `recheck2` NN1, m-f);
- a project token or any other agent: never.
Every reader (H1's `launch` and `acceptStart`, S, O, and B's caller) tests `verdict.kind === "allowed"`, and H2 and D test `parsed.kind === "parsed"`, since `core` and `app` refuse an object literal with an `ok` field.
A placement is live while its run is not ended (a join on step 2's `runs`); an ended run's placement neither counts nor starts.
The machine is chosen here, so the mode compared is the mode of the runner that will run it; the start frame carries that mode and the runner refuses a mismatch (call 7).
Event kinds `run-placed`, `run-placement-started`, `run-relayed`, `run-starts-setting`, all in `WORK_ITEM_EVENTS`.
Tests first: each answer above; a `claude-code` session in `default` starting `claude-code` where the runner's mode is `default` acts at once, and where it is `acceptEdits` is held; a `claude-code` session starting `cloud` is held; a `codex` `read-only` session starting `claude-code` is held; `starts: held` holds a same-kind start; a same-kind same-mode start whose only online runner is another machine is held, and with both online the starting machine is chosen and acts at once; a start whose own or target mode has no rank is held; a session on another task, on its parent, or at depth 2 is refused; the fifth live and the eleventh total start under one root are refused; an ended run's placement is not live, does not count, and cannot start; a project token naming a live session is refused; no online runner gives `machine: null`; `below` finds grandchildren; the events move no head (between a record read and its publish).
Done: `mayStart` decides every case of section 5's attacker list for starts, and the placements projection rebuilds.

### Wave 3

#### H1 · Dispatch

Files: `ts/src/app/dispatch.ts` (new: `launch`, `acceptStart`, the per-root queue, and the `HubEvents` side), `ts/src/app/dispatch-tree.ts` (new: ending a session and everything below it, and closing the starts it asked for), `ts/src/store/last-event.ts` (new: the last event sequence of a task, its children, and their threads), one line in `ts/src/app/index.ts`; tests `ts/tests/app/dispatch.test.ts`, `ts/tests/app/dispatch-tree.test.ts`, `ts/tests/app/dispatch-events.test.ts`, `ts/tests/store/last-event.test.ts`.
Consumes: P's `RunnerHub`, `HubEvents`, `Start`, and `AgentKind`; G's `startRules`, `Placements`, and `MAX_TOTAL_PER_ROOT`; S's `StartItems`; A2-2's `startRun`, `endRun`, and the run record read by `runOf` (the asking session's role, `recheck2` m-g); A2-5's `brief`; M2-1's `ProjectTasks`; M2-4's `writeMessage`; `Clock`.
Produces, verbatim:

```ts
export interface LaunchRequest {
  readonly project: string;
  readonly task: string;
  readonly agent: AgentKind;
  readonly subject: string | null;   // an a- artefact for the thread (A2-7), or the task
  readonly seen: number | null;      // the person's last read sequence (call 11); null from a session
}
export type LaunchAnswer =
  | { readonly kind: "started"; readonly session: string; readonly machine: string; readonly cloud: string | null }
  | { readonly kind: "waiting"; readonly item: string; readonly reason: StartWaitReason }
  | { readonly kind: "refused"; readonly why: string };
export interface Dispatch extends HubEvents {
  launch(actor: Actor, request: LaunchRequest): Promise<LaunchAnswer>;
  acceptStart(actor: Actor, project: string, item: string, seen: number): Promise<LaunchAnswer>;   // person only; launches a waiting start
  stop(actor: Actor, project: string, session: string): Promise<readonly string[]>;  // the sessions stopped, the named one first
}
export interface DispatchDeps {
  readonly hub: RunnerHub;
  readonly placements: Placements;
  readonly items: StartItems;
  readonly rules: (project: string) => MayStart;
  readonly runs: { startRun: StartRun; endRun: EndRun; runOf: RunOf };   // A2-2's, renamed in the brief
  readonly brief: (project: string, task: string) => Promise<string>;
  readonly tasks: (project: string) => ProjectTasks;
  readonly lastEvent: (project: string, task: string) => Promise<number>;
  readonly write: WriteMessage;                            // M2-4's one write path
  readonly clock: Clock;
}
export function dispatcher(deps: DispatchDeps): Dispatch;
```

`launch`, in order, inside one promise chain per root, keyed by the request's task for the person and by the starting session's placement `root`, read before entering the chain, for a session, so launches under one root never interleave (call 8; `recheck` NI5, `recheck2` m-c): the task exists and is assigned (call 10); `seen` is not below `lastEvent` (call 11); `mayStart` (G); for a session's start, a refusal `limit` when the root's total of placements and open `start` items with that root would pass `MAX_TOTAL_PER_ROOT` (call 8; `recheck2` m-d); `machine` null, else a `start` item with reason `no-runner`; `hold`, else a `start` item with reason `held`; `startRun` with `token: agent !== "cloud"`; the placement with mode, starter, parent, root, and depth; the opening thread message with the thread's `session` (call 17); `hub.start` with the verdict's mode, root, and depth; on `refused` or `lost`, `endRun` and a refusal naming the reason; on `started`, the placement's reported mode and cloud ID recorded and, when `flag`, a `started` item.
`acceptStart` runs in the chain of the item's root, re-reads the item, checks `seen` as a launch of hers does, rebuilds the asking session's actor as A2-1's `agent(role, { id, task })` from its run record (`runOf`; `recheck2` m-g), re-runs `mayStart` as that actor (its starter, parent, root, and depth kept), ignores only `hold`, and closes the item as `launched`; an item whose asking session has ended is already closed (`recheck` m5).
Every end of a session, by `stop`, by `exited`, or by `welcome`, goes through one function in `dispatch-tree.ts` that calls `endRun`, ends every live session `below` it (each through `hub.stop` for local ones), and closes the open `start` items it asked for as `ended` (`recheck` m6); the person may stop any session, a session only those below it.
`welcome` ends every live local placement of the machine missing from `live` and answers the live local placements it keeps (call 12, call 21); `lost` ends nothing, since a session may outlive a dropped link until the next `welcome`.
`relayed` advances the placement's position to the given cursor and never moves it back.
Tests first, with a fake hub and fake ports: each step's refusal, in that order; two launches fired together under one root at 3 live give one `started` and one refusal, and so do an `acceptStart` and a `launch` fired together under one root at 3 live; two sessions' launches on two children of one root are serialised; a session's start whose root already holds placements and open `start` items up to 10 is refused `limit`; the token minted for a local start and none for a cloud one; `refused` and `lost` from the hub each end the session (the token refused after); a session's same-kind start is `started` with an item, its cloud start a `start` item with reason `held`, and the person's start makes no item; `acceptStart` with a stale `seen` is refused, and an accepted start keeps the asking session's root and depth and reaches `mayStart` with the role from its run record; the fifth live start under one root refused (G through dispatch); `stop` of a parent stops its children and grandchildren; an `exited` session's open `start` items close; `welcome` without a pending session ends it; `placedOn` false for a session of another machine; a `reply` becomes one thread message by the session's actor; a `relayed` below the recorded position is dropped.
Done: every branch of `launch`, `acceptStart`, and the end function runs against fakes, and `last-event` answers from a real store.

#### H2 · The runner hub and its socket

Files: `ts/src/api/runner-hub.ts` (new: links by machine, pending starts, the machine of each cloud session's last `say`, ping and drop), `ts/src/api/runner-socket.ts` (new: the upgrade, the challenge, `hello`, and the frame checks), `ts/src/api/serve.ts` (`listen` takes optional `websocket` handlers), `ts/src/api/setup.ts` (`ServerIo.listen`'s type, `:12-16`, the new argument optional, and `serverCommand`, `:129`, still passing none; `recheck` NI7), `ts/src/api/http.ts` (a `GET /api/v1/runner` branch before the non-POST refusal, `:44`), `ts/src/main.ts` (the `listen` implementation, `:38-49`); tests `ts/tests/api/runner-hub.test.ts`, `ts/tests/api/runner-socket.test.ts`, additions to `ts/tests/api/serve.test.ts` and `ts/tests/api/http.test.ts`.
Consumes: P (all of it), M's `machineKeys`, `Timers`, `Clock`.
Produces, verbatim:

```ts
// api/runner-hub.ts
export interface Hub extends RunnerHub {
  attach(machine: OnlineMachine, link: Link): LinkEvents;   // after the proofs; closes an older link of the machine
}
export function runnerHub(events: () => HubEvents, timers: Timers, log: (line: string) => void): Hub;   // events late-bound, since dispatch needs the hub

// api/runner-socket.ts
export interface SocketData { readonly machine: string; readonly nonce: string }
export function runnerUpgrade(request: Request): SocketData | null;   // null (401, no body) only for a missing or malformed Lodge-Machine or Lodge-Nonce
export function runnerSocket(hub: Hub, accounts: Accounts, random: (bytes: number) => Uint8Array): {   // draws the secret s from random(32) once
  open(data: SocketData, link: Link): void;      // `challenge` with proof(serverKey, nonce); proof(s, machine + nonce) for an unknown or revoked machine
  message(data: SocketData, text: string): void; // the first frame must be `hello` whose key's keyCheck matches; then the frame checks of call 21
  close(data: SocketData, code: number, reason: string): void;
};
```

No frame is accepted before `hello`'s key matches, and a wrong key, an unknown or revoked machine, or a second `hello` closes the link, the first three with one close code and reason; an unknown machine gets a challenge keyed by the per-process `s`, so it repeats for a repeated nonce as a known machine's does, and neither the challenge nor the close is an oracle for machine IDs (call 5; `recheck` m3, `recheck2` m-b); the path takes no cookie and no token (`spec-review` I8, section 5).
For a cloud session, `relayed` is accepted from the machine its last `say` went to, and from no other (call 21; `recheck` NI4); for a local one, `placedOn` decides.
A `send` answered by -1 counts as a closed link: pending starts answer `lost`; a pending start answers `lost` after 90 seconds on `Timers` (call 22; `recheck2` m-d).
Tests first: a wrong runner key closes before any other frame is read; a frame before `hello` closes; a revoked or unknown machine gets a challenge and is closed on its `hello`; two connects with one nonce get equal proofs, for a known machine and for an unknown one; a wrong key, an unknown machine, and a revoked machine are closed with one code and reason; the stored check never equals the key sent; a `started` for a session not pending on that machine is dropped and logged by type only; a cloud follow-up sent through a second runner advances `relayed` once, and a `relayed` for it from the first runner is dropped; ping every 30 seconds, drop after 90 (fake timers); a second link of a machine closes the first; `start` answers `lost` when the link closes, when `send` returns -1, and after 90 seconds without an answer (fake timer); `http.ts` routes the upgrade before refusing a GET, and every other GET is still refused; the `serve.ts` glue under `spyOn(Bun, "serve")`, with and without handlers.
Done: the hub and socket pass the attacker cases of section 5 that reach the server, against `linkPair` and the fake socket.

#### D · The daemon

Files: `ts/src/runner/daemon.ts` (new: the link's frames), `ts/src/runner/sessions.ts` (new: live sessions, folders busy, the limit, `say` positions), `ts/src/runner/folders.ts` (new: picking a mapped folder whose `.lodge.toml` names this server and the project), `ts/src/runner/log.ts` (new: one line per start, refusal, and end), its exports in `ts/src/runner/index.ts`; tests `ts/tests/runner/daemon.test.ts`, `ts/tests/runner/sessions.test.ts`, `ts/tests/runner/folders.test.ts`, `ts/tests/runner/log.test.ts`.
Consumes: P (frames, `serverKey`, `runnerKey`, `proof`, `sameText`, `MODES`, `MAX_DEPTH`, `Link`, `Timers`), L (`Spawner`, `LOCAL_AGENTS`, `sessionEnv`, `lodgeLine`), R (`RunnerConfig`, `FolderSettings`, `configPath`).
Produces, verbatim:

```ts
// runner/daemon.ts
export interface CloudAgent {
  start(spawner: Spawner, folder: string, executable: readonly string[], prompt: string):
    Promise<{ readonly kind: "started"; readonly cloud: string } | { readonly kind: "refused"; readonly reason: "untrusted-folder" | "no-cloud-id" }>;
  followUp(spawner: Spawner, folder: string, executable: readonly string[], cloud: string, text: string): Promise<boolean>;
}
export interface DaemonDeps {
  readonly config: RunnerConfig;
  readonly spawner: Spawner;
  readonly local: typeof LOCAL_AGENTS;
  readonly cloud: CloudAgent | null;       // null until C1: a cloud start is refused `agent-off`
  readonly folders: FolderSettings;
  readonly timers: Timers;
  readonly random: (bytes: number) => Uint8Array;
  readonly log: (line: string) => void;
  readonly env: Readonly<Record<string, string | undefined>>;
}
export interface Daemon {
  nonce(): string;                          // for the Lodge-Nonce header of the next connect
  connect(link: Link): LinkEvents;
  stopAll(): Promise<void>;
}
export function daemon(deps: DaemonDeps): Daemon;
```

The daemon checks the server's proof in `challenge` against `proof(serverKey(token), nonce)` before anything else and closes on a mismatch, so `kR` is sent only to a server that proved itself; answers `hello` with `runnerKey(token)`, its live local sessions, and each enabled kind's mode; on `welcome` stops every local child not in the list (call 12); refuses a start for a project with no mapped folder, a folder whose `.lodge.toml` does not match, an agent the config does not list, a mode other than its config's for that kind, a depth above `MAX_DEPTH`, a full limit, or every folder busy, each with its `Refusal`; answers `started` with the mode it used; fills `LocalStart.claudeFolder` from `env.HOME` and refuses every local Claude Code start `agent-off` when `HOME` is unset or not absolute (call 15); delivers a `say` only when its position is above the last delivered for that session; sends a session's `exited` once, after its last `reply` (`build-review` L-3, `recheck` m8); logs root and depth with each start, and never a frame body, a brief, a message, a token, or a key.
Tests first, over `linkPair` with a fake spawner and the fake agents: each refusal; a wrong server proof closes before any `start` is read and no `hello` is sent; a start runs the fake with the recorded argument list and the token only in its environment; two `say`s at one position deliver once; a reply written just before exit arrives before `exited`, and `exited` arrives once; `welcome` without a running session stops it; `stopAll` leaves no child; the log of a full run holds neither token, runner key, nor brief.
Done: a fake server drives a local session from `start` to `exited` through the daemon.

#### X · The Codex agent

Files: `ts/src/runner/agent-codex.ts` (new), one line in `ts/src/runner/agents.ts` (the `codex` row), `ts/tests/fixtures/fake-codex.ts` (new); test `ts/tests/runner/agent-codex.test.ts`.
Consumes: L's `Spawner`, `LocalAgent`, `lodgeLine`; P's `MODES`.
Produces, verbatim:

```ts
export const CODEX_THREAD = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function codexArgs(mode: string, thread: string | null): readonly string[];
export const codexAgent: LocalAgent;
```

The planner's expectation, settled by K4: each turn is one process, `[...executable, "exec", "--json", "--sandbox", mode, "-"]` for the first and `[...executable, "exec", "resume", <thread>, "--json", "--sandbox", mode, "-"]` after, the text always on standard input, the thread ID read from the first turn's output and refused unless it matches `CODEX_THREAD`; `mode` is `read-only` and the runner refuses `workspace-write` until K4 (call 15).
Tests first: the recorded argument lists exactly; `--sandbox` present on every turn; no `danger-full-access` and no bypass flag in any list the module can build; a thread ID with a leading `-`, 36 dashes, or a newline refused; the token only in the environment.
Done: a fake Codex session runs a brief and one follow-up through `LOCAL_AGENTS.codex`.

### Wave 4

#### O · Operations, wiring, and the page's session forms

Files: `ts/src/api/runner-operations.ts` (new: the person operations below), `ts/src/api/agent-launch.ts` (new: `session-launch` for a session token), one line in `ts/src/api/person.ts`, one line in `ts/src/api/operations.ts`, `ts/src/api/options.ts` (`runners?: Runners`), `ts/src/api/setup.ts` (`serverCommand`, `:129`, builds `runnerSocket(runners.hub, accounts, random)` when `options.runners` is set and passes it to `io.listen`; `recheck` NI7), `ts/src/main.ts` (the hub, dispatch, and settings built and passed), `ts/tests/api/world.ts` and `ts/tests/e2e/server.ts` (the same, with a fake hub), `ts/src/api/page.html` and `ts/src/api/page.js` (a "Sessions" section: launch on a task, the live sessions with "Stop", and the `start` and `started` items with "Launch", "Dismiss", and "Confirm"); tests `ts/tests/api/runner-operations.test.ts`, `ts/tests/api/agent-launch.test.ts`, additions to `ts/tests/api/operation-cases.ts`, `ts/tests/e2e/sessions-page.test.ts`.
Consumes: H1's `Dispatch`, H2's `runnerHub`, `runnerUpgrade`, `runnerSocket`, G's `StartsSettings`, S's operations.
Produces, verbatim:

```ts
// api/options.ts addition
export interface Runners {
  readonly dispatch: Dispatch;
  readonly hub: RunnerHub;
  readonly starts: StartsSettings;
}
// ApiOptions gains: readonly runners?: Runners;   // absent: every runner operation answers "no runners on this server"
```

Operations, person-only by cookie and Origin: `session-launch {project, task, agent, subject?, seen}`, `session-stop {project, session}`, `start-accept {project, item, seen}`, `starts-set {project, value}` (the one start rule step 4 lets her change, held for nobody since she makes it), `sessions {project}` (live placements with machine, starter, and depth), `machines-online {}`.
Agent operation: `session-launch {project, task, agent, subject?}` for a session token only, answering `started`, `waiting` (with the item, when held or no runner is online), or the refusal; a project token, or a token whose session is not live, gets 403 with "only a live session or the person starts sessions"; any field beyond these gets "unknown field" (call 8).
Tests first: each operation refuses an agent token where person-only and a cross-origin request; the agent `session-launch` refuses a project token and an extra `folder`, `mode`, `sandbox`, `executable`, `args`, `env`, or `machine` field; a session's `cloud` launch answers `waiting` with reason `held`; `runners` absent gives the sentence; `serverCommand` passes the socket handlers only with `runners` set; `starts-set` moves no head; the page lists a fake hub's session and stops it.
Done: through `tests/api/world.ts`, the person launches, sees, and stops a session on a fake hub, and a session launches its child.

### Wave 5

#### T · The relay and the reply form

Files: `ts/src/app/relay.ts` (new: the predicate of call 18, one relay chain per placement, and the choice of runner for a cloud session), `ts/src/app/threads.ts` (an `afterPublish` port called once after a publish in `writeMessage`, `:192-206`; if the file passes 300 lines, the publish branch moves to `ts/src/app/thread-publish.ts` in this slice), `ts/src/api/page-reply.ts` (new: person-only `page-reply {project, thread, text}`, writing with `where: "lodge page"`), one line in `ts/src/api/person.ts`, `ts/src/main.ts`, `ts/tests/api/world.ts`, and `ts/tests/e2e/server.ts` (the `afterPublish` wiring, and `welcome` wrapped to resend), `ts/src/api/page.html` and `ts/src/api/page.js` (a reply field under a session's thread); tests `ts/tests/app/relay.test.ts`, `ts/tests/api/page-reply.test.ts`, additions to `ts/tests/app/threads.test.ts`.
Consumes: M2-4, G's `Placements.ofThread`, `liveOn`, `liveCloud`, and `relayedUpTo`, P's `RunnerHub.say`, `RunnerHub.online`, and `HubEvents`, H1's `Dispatch`, M's `machineKeys` (through `personOf`, wired in `main.ts`).
Produces, verbatim:

```ts
export type AfterPublish = (project: string, thread: string, actor: Actor, message: { readonly cursor: number; readonly by: string; readonly text: string }) => Promise<void>;   // cursor: the seq M2-4 stores for the message
export function relaying(hub: RunnerHub, placements: Placements, threads: (project: string) => { row(id: string): Promise<WorkThreadRow | null> },
  owner: (project: string, task: string) => Promise<string | null>, personOf: (machine: string) => Promise<string | null>): {
  readonly afterPublish: AfterPublish;
  resend(machine: string): Promise<void>;   // the chains of the machine's live placements and of every live cloud placement of its person, from `relayed`
};
```

`afterPublish` and `resend` only trigger a placement's relay chain, one per placement: on each trigger it reads the stored row and sends, in cursor order, every message past the last position sent that passes the predicate of call 18, so the live path and the resend are one function and a later publish never overtakes an earlier one (`recheck` NB2, NI10, `recheck2` m-h).
The last position sent starts at `relayed`, and a resend starts again from `relayed`, so a `say` lost in a drop is sent again (call 20); a `say` answered false stops the chain until the next trigger.
For a cloud placement the chain sends through the starting machine when it is online, else through any `hub.online(owner)` machine whose `agents` has `cloud`; with none it waits for the next trigger (call 24; `recheck2` NN2).
`resend(machine)` triggers the chain of every live placement on the machine (`liveOn`) and of every live cloud placement whose owner is the machine's person (`liveCloud`, `personOf`).
Tests first: a person's published message in a session's thread is sent once with its cursor; an agent's message whose `by` is the person is not sent; a held message is not sent, and is sent once approved, with the approval's cursor; a message in another thread, by another person, or to an ended session is not sent; `resend` after `welcome` sends only the owner's messages past `relayed`, and neither an agent reply nor the session's own reply past it; a held message approved while the runner was offline is resent once; two messages whose publishes finish out of order are both delivered, in cursor order; a cloud follow-up with the starting runner offline goes through another online runner with `cloud`; a second runner connecting resends a waiting cloud follow-up; `page-reply` refuses an agent token and a cross-origin request; the cloud `say` carries the cloud ID.
Done: in `world.ts`, the person's page reply reaches a fake session and its answer returns to the thread.

#### W · `lodge runner serve`

Files: `ts/src/runner/websocket-link.ts` (new, the one module with `new WebSocket`), `ts/src/runner/serve.ts` (new: connect, reconnect with backoff, and stop on SIGINT and SIGTERM), `ts/src/runner/command.ts` (the `serve` verb), its exports in `ts/src/runner/index.ts`; tests `ts/tests/runner/websocket-link.test.ts`, `ts/tests/runner/serve.test.ts`, `ts/tests/e2e/runner-in-process.test.ts`.
Consumes: D's `daemon`, R's `readConfig` and `RunnerIo`, L's `bunSpawner`, P's `Timers`.
Produces, verbatim:

```ts
export function websocketLink(url: string, machine: string, nonce: string, events: LinkEvents): Link;   // wss://, or ws:// to loopback; headers Lodge-Machine and Lodge-Nonce
export function serveRunner(io: RunnerIo, timers: Timers, open: typeof websocketLink): Promise<number>;
```

Tests first: the URL is the config's server with `/api/v1/runner`, `https` turned to `wss`; the two headers and no token in URL or header; reconnect after 1 second doubling to 60 (fake timers); SIGTERM stops every child before exit; the in-process e2e joins the real hub and daemon through `linkPair` with the fake agents, from launch to a reply returned through H1's `reply` to stop; a person's message relayed in is T's own test (`recheck` m7).
Done: the in-process e2e passes and leaves no child.
The coordinator runs K2, K3, and K4 after wave 5, before wave 6 starts.

### Wave 6

#### C1 · Cloud start and follow-up

Files: `ts/src/runner/agent-cloud.ts` (new), one line in `ts/src/runner/serve.ts` (`cloud: cloudAgent`); test `ts/tests/runner/agent-cloud.test.ts`.
Consumes: D's `CloudAgent`, L's `Spawner.terminal`, `splitLines`, `plain`, `lodgeLine`, P's `CLOUD_ID` and `CLOUD_ARGUMENT_LIMIT`.
Produces, verbatim:

```ts
export function cloudStartArgs(prompt: string): readonly string[];                 // ["--cloud=" + prompt]
export function cloudFollowUpArgs(cloud: string, text: string): readonly string[]; // ["-p", "--cloud", cloud, "--output-format", "json", "--", text]
export function cloudIdOf(line: string): string | null;                            // the `View:` line, anchored to CLOUD_ID
export const cloudAgent: CloudAgent;
```

Tests first: a prompt starting with `-` stays inside `--cloud=`; a follow-up text starting with `-` comes after `--`; a cloud ID with a newline, a space, or a leading `-` is refused before spawning; a brief whose `--cloud=` argument passes 120 KiB of UTF-8 is refused `brief-too-long`, measured in bytes (a brief of three-byte characters under the limit in characters is refused); the ID read from coloured output split across chunks; the trust question answers `untrusted-folder` and stops the process; 60 seconds without an ID answers `no-cloud-id` (fake timer); the terminal closed after exit; the process exit is not reported as `exited`; a follow-up whose JSON is not `ok` answers false.
Done: a cloud start and a follow-up run against `fake-claude.ts`, one of them through the real `Bun.Terminal`.

#### C2 · Cloud identity and reports

Files: the module where B checks a project token naming a session (named by the preflight; C2 narrows the check to a live cloud placement of the token's project whose task is the call's), `ts/src/hook/report.ts` (the cloud marker, and the message only with it), the module of step 2's report payload types in `app` (`session-reply {claudeSession, text}` added, and `session-usage`'s `session` nullable), the server operation for `session-reply` beside B's report operations, `ts/src/main.ts` (F's `send` for the new kind; `recheck` m9), `ts/src/runner/command.ts` (the `cloud-setup` verb printing the allowed domain and network secret steps of s-xe5bmq), `ts/src/api/page.html` (the same text in the Machines section); tests beside each.
Consumes: A2-4, M2-6, G's `Placements.ofCloud`, P's `CLOUD_ID`.
Produces, verbatim:

```ts
export interface SessionReply { readonly claudeSession: string; readonly text: string }   // no lodge session: the cloud hook has no LODGE_SESSION and is mapped by claudeSession (call 26)
export function isCloudSession(env: Readonly<Record<string, string | undefined>>): boolean;   // the marker K5 names
```

Tests first: a project token naming a live cloud session on another task is refused, and one naming a local session is refused; a Stop report without the marker sends usage only and never the message; `session-reply` for a `claudeSession` with no cloud placement is refused; the reply becomes one thread message by the session; `cloud-setup` prints no secret.
Done: with the fake hook payload, a cloud session's reply lands in its thread; the coordinator then runs K5 and K6.

## 9. After the slices

- **Preflight before wave 2:** the coordinator compares A2-1 to A2-7 with the merged step 2 slices B to F, names the modules G and C2 edit, replaces `startRun` and `endRun` by B's names in the briefs, checks that a work thread's `session` column is the opening session of call 17 (M2-4), checks that `PROJECT_NAME` can be read from `core` for P (or names where P takes it), checks that B's run record holds the role `runOf` reads (A2-2), checks what step 2's `mayStart` answers (its result type, which G's `StartVerdict` replaces in the `kind` form, and that it answers allowed for the person only), and checks A2-4's actor for a project token naming a live session, so G can tell it from a session token (`recheck2`, "Also seen"); a mismatch is a plan fix round, not a builder's call.
- **K outcomes** go into each wave's merge notes; a K that contradicts a call (`--verbose`, `--disallowedTools`, the read and `.mcp.json` questions, stdin closing, the Codex arguments, the cloud forms, the hook marker) is a fix round on the slice that holds it, and the fake is corrected in the same round.
- **Decisions recorded:** once the author answers section 4, the coordinator records the calls she confirms with `lodge add` (the planner never runs it).
- **Plan files:** when the last slice merges, this plan, its progress notes, and its reviews move to the done folder of the plans, links fixed.
- **Next plans:** the mailbox branch (s-pammwd, s-n4pdfq), with its own security review; then step 5, whose role table replaces call 7's fixed rule and the `starts` setting inside `startRules`; a separate user for the runner (F-12) as its own small plan if she wants it.

## 10. Findings and where the plan answers them

### Review round 1 (`spec-review`, `build-review`)

| Finding | Where |
|---|---|
| spec B1 argument injection | call 14; L, X, C1 tests; section 5 |
| spec B2 relay of agent-written text | calls 18, 20 (one predicate on both paths); T (`afterPublish`, `resend`) |
| spec B3 no human input to the relay | call 19; T (`page-reply`) |
| spec R1 sessions starting sessions | calls 7, 8, 9 (kind and mode held, per-root queue); G, H1, O, D (depth tripwire); section 5 |
| spec I1 Codex sandbox | call 15; X; K4 |
| spec I2 a session widening the next | call 15 (`DENIED_WRITES` with `.git/**` and `.mcp.json`); L, X; K3, K4 |
| spec I3 folder trust in print mode | call 13 (`add-project` as the trust act); R; K3 |
| spec I4 frames not checked against the machine | call 21; H2, H1 (`placedOn`) |
| spec I5 cloud sessions ended by local mechanisms | calls 21, 23; H1 (`welcome`), C1 |
| spec I6 cloud follow-ups after restart | call 24; P (`say.cloud`), T, C1 |
| spec I7 lost start leaves an agent running | call 12; H1, D (`welcome`) |
| spec I8 loopback impersonation | call 5 (separate keys, runner key sent only after the server's proof); P, M, H2, D; K2 |
| spec I9 agent text in the first message | calls 9, 11 (`seen` on launches and on accepting a held start), A2-5; H1, O |
| spec I10 manual sessions' last message | call 26; C2 |
| build H1-1 the `start` item | call 9; S, O |
| build H2-1 `listen` wiring files | H2 (optional handlers), O (`serverCommand` in `setup.ts`) |
| build W0-1 rule edits and their Done | wave 0 (Done per kind of rule) |
| build W0-2 fakes, knip, and `PATH` | wave 0; section 6 |
| build L-1 the pseudo-terminal | call 23; L (`terminal`), C1 |
| build L-2 process groups and the kill | call 16; L, `children.ts`; K3 (stdin closing) |
| build L-3 framing and exits mid-message | L (`splitLines`, tests); D (`exited` once, after the last `reply`) |
| build H1-2 event names and `heads.rev` | section 7; S, G, M |
| build S2-1 role is not the session ID | A2-1 |
| build S2-2 duplicate cloud identity | call 25; C2 (`SessionReply` without a lodge session, F's sender in `main.ts`) |
| build S2-3 smaller mismatches | section 2; call 20 (the position is the event seq) |
| build T-1 no human input | call 19; T |
| build M-1 rate limit, route, `events.ts` | M |
| build R-1 `lodge runner` and the grammar | call 29; R |
| build R-2 `add-project`'s file check | R (`isFolder`) |
| build D-1 `Timers` twice, hot files | P (`core/timers.ts`); section 7 splits; H1, H2, T |

### Recheck (`recheck`)

| Finding | Where |
|---|---|
| NB1 a session starts any kind at once | calls 7, 9; G (`hold` by kind and `modeRank`, `cloud` always held); P (`hello.agents`, `Start.mode`); D (`mode-off`); section 5; F-5 |
| NB2 `resend` without the predicate | call 20; T (`resend` filters by owner, never the session; tests) |
| NI1 `@noble/hashes` in `app` | P (`core/runner-proof.ts`) |
| NI2 M and R need a slice of their own wave | P (`MODES` in `core/runner-modes.ts`); M (keys through `hashSecret`, vectors pinned in P and M) |
| NI3 the stored hash is both sides' credential | call 5 (`kS`, `kR`, stored `keyCheck`); P, M, H2, D; section 5 |
| NI4 cloud follow-up through another runner | calls 21, 24; P (`say` records the machine); H2 (test) |
| NI5 per-root limits race | call 8; H1 (one chain per root; test); P, D (`depth` tripwire) |
| NI6 placements have no end | G (live = run not ended, A2-2 consumed; test) |
| NI7 `serverCommand` unwired | H2 (handlers optional), O (`setup.ts`) |
| NI8 `.git/config` writable | call 15; L (`DENIED_WRITES`); K3 (`.mcp.json`, file-moving Bash) |
| NI9 a session reads the machine token | calls 15, 28; L (`Read` deny on the config folder); F-7, F-12; section 5 |
| NI10 relay position | calls 17, 20; M2-4; G (`relayed` is a cursor); T; section 9 preflight |
| m1 `CODEX_THREAD` | call 14; X |
| m2 the kernel's per-argument limit | call 23; P (`CLOUD_ARGUMENT_LIMIT` in bytes); C1 (test); F-9 |
| m3 random proof or 401 | call 5; H2 (a challenge keyed by the per-process secret for an unknown machine; 401 only for a missing header) |
| m4 two definitions of root | call 8; G |
| m5 `acceptStart` without `seen` | call 9; H1, O |
| m6 starts left open by exit or `welcome` | call 8; H1 (one end function) |
| m7 W's e2e and T | W |
| m8 `exited` after the last `reply` | D |
| m9 `SessionReply.session` | C2 |
| m10 wave 0 Done | wave 0 |
| m11 section 7's file name | section 7 |
| m12 one folder per project | F-5's cost line |

### Second recheck (`recheck2`)

| Finding | Where |
|---|---|
| NN1 same kind and mode across machines | calls 7, F-5 (at once only on the starting session's own machine, any other machine held; two folders on one machine taken as equal in rights); G (`machine` and `hold`; tests); section 5 |
| NN2 cloud follow-ups only through the starting machine | call 24; G (`liveCloud`); T (another online runner with `cloud`; `resend` covers the person's cloud placements; `personOf`; tests) |
| m-a key vectors named, not given | call 5 (UTF-8 bytes, keys as lowercase hex text); P (the vector for `lodgem_testvector`, recomputed with Python's `hashlib` and `hmac`); M (pins it) |
| m-b random proof as an oracle; the store-copy claim | call 5 and section 5 (per-process `s`, `HMAC(s, machine ‖ nonce)`; the qualifier on a store copy, and revoking after a compromise); H2 (equal proofs for one nonce, one close code and reason; tests) |
| m-c the per-root chain's key | call 8; H1 (task for the person, the starting placement's `root` for a session; `acceptStart` in the same chain; tests) |
| m-d `start` without a timeout; unbounded held starts | calls 8, 22; S (`StartItem.root`); H1 (open `start` items count toward the root's 10); H2 (`lost` after 90 seconds) |
| m-e the deny paths' form and the missing write denies | call 15, F-3, F-12; L (`claudeFolder`, `absoluteRule`, the test pins the form); D (`HOME`); K3 |
| m-f a mode outside `MODES` ranked -1 | call 7; P (`modeRank` answers null; such a `hello` refused); G (held when either mode has no rank; test) |
| m-g `acceptStart` needs the asking session's role | A2-2 (`runOf`); H1 (Consumes, `DispatchDeps.runs.runOf`; test); section 9 preflight |
| m-h two quick messages can lose the first | T (one relay chain per placement for both paths; test) |
| Also seen: approval widens descendants | F-5's cost line |
| Also seen: A2-4's actor shape | section 9 preflight |
| Also seen: the say-machine record is in memory | call 20 (a cloud follow-up may be sent twice after a server restart), unchanged |

Not taken as written:
- `spec-review` I8 asked that an upgrade fail 401 before any frame; the upgrade refuses a missing or malformed header with 401, but an unknown machine gets a challenge keyed by a per-process secret, so the answer is no oracle for machine IDs (`recheck` m3, `recheck2` m-b); the guarantee rests on no frame being accepted before the runner's key matches (H2).
- `recheck` NI2 proposed `machineKey` answering the hex-decoded token hash; NI3's separate keys replace it, so M stores the server key and the runner key's check, both through `hashSecret` (`ts/src/api/tokens.ts:6-8`), and P and M pin the same vectors.
- `recheck` NI3 proposed `SHA-256("server" ‖ token)`; the plan uses the prefixes `"lodge server key:"` and `"lodge runner key:"`, the same construction with names that cannot collide with another use of SHA-256 over a token in lodge.
- `recheck` NB1's smallest change compares modes, which the server does not know today; the plan adds the runner's modes to `hello`, the chosen mode to `start`, and a runner refusal on mismatch, so the comparison is against what will actually run.
- `recheck2` m-f proposes that G hold whenever either rank is -1; by the coordinator's ruling a mode outside `MODES` is refused and never ranked, so `modeRank` answers null instead of -1 (`core/runner-modes.ts` in P), and G holds when either answer is null.
- `recheck2` NN2 says its fix stays inside T; T needs every live cloud placement whose starting machine is offline, which `liveOn(machine)` cannot give, so G's `Placements` gains one read, `liveCloud`, consumed in a later wave.
- `recheck2` m-d counts the open `start` items of one starter; the plan counts every open `start` item under the root, since several sessions under one root could otherwise each add 10, and because `counts` reads placements only (G) and G cannot consume S in the same wave, `StartItem` carries `root` and H1 adds the open items to G's total.

## 11. Also seen

- The `starts` setting stays in a store of its own (`store/starts-settings.ts`), not in `project_settings` as `recheck` "Also seen" suggests: the `project` event that writes `project_settings` also writes `heads` (`ts/src/store/events.ts:73-81`), so `starts` there would move the head, against the coordinator's ruling 5.
- `detached: true` children outlive a runner killed by SIGKILL unless the agent exits on standard-input end; K3 checks it for `claude`, and K4 should check `codex exec` the same way.
- Cloud placements count as live toward the root's 4 until she stops them (call 8), so a coordinator that has started cloud sessions reaches the limit sooner than its local work suggests.
- `page.js` (264 lines) grows in M, O, T, and C2; the size check counts only `.ts` (`ts/tests/structure/calls.ts:6-15`), so the file can grow long without a failure; step 3 replaces it.
- Step 2's call 10 still says a session token "cannot start sessions" (`step2:76`); consistent with A2-3's step 2 answer, which G widens.
- `PROJECT_NAME` lives in `app` (`ts/src/app/project-name.ts:1`) while P's parser in `core` needs it; the preflight settles whether it moves to `core` (section 9).
- The `absoluteRule` form (L) is the planner's recollection until K3; if K3 finds neither `//path` nor `/path` absolute, the config folder and `~/.claude` denies need another mechanism, and the `Read` deny of F-12 is void until then.
- The 90-second `lost` (call 22) is safe only while the runner's 60-second wait for a cloud ID (call 23) stays below it; a later change to either should move both, so the two constants belong together in P.
- knip with `"tests/fixtures/*.ts"` in `entry` while `tests/fixtures/` does not exist may print a configuration hint, and `includeEntryExports: true` means every export of `children.ts` needs a reader (`recheck` section 3).

Model: drafted on Opus 5.5.

## 12. What the build changed against the plan

### Names that differ

- `mayStart` is `startRules` (`ts/src/app/start-rules.ts:68`); whether an actor may record a session on a task is `mayRecordSession` (`ts/src/app/session-rules.ts:17`).
- The limits of call 8 are counted per chain by `Placements.counts` (`ts/src/store/placements.ts:165`).
- One reply bound and one sentence for what is left out serve the server, the runner, the relay, the page's reply, and cloud follow-ups: `REPLY_LIMIT` and `leftOut` (`ts/src/core/text.ts:62-64`).
- A start's pending answer, its 90-second `lost`, and the bound of 64 pending starts per link live in `ts/src/api/runner-starts.ts:4-5`, beside the hub.
- The close codes of a runner link are one table in core (`ts/src/core/runner-close.ts`), the server's reasons over it in `ts/src/api/runner-close.ts:9`.
- Codex is held at `read-only` by one gate, `codexRuns` (`ts/src/runner/agent-codex.ts:15`).
- Tests join a server and a runner on one in-memory link, `linkPair` (`ts/tests/core/link-pair.ts:17`).
- The server's keys are kept in a table `server_values`, migration 12 (`ts/src/store/accounts.ts:270-272`).

### Calls changed or overturned

- Call 22: a `send` that Bun answers -1 is queued under back-pressure, not a closed link; only 0, dropped, counts as closed (`ts/src/api/serve.ts:49-50`).
- Call 22: a start's `started` or `refused` settles beside the link's frame queue, so an `exited` waiting in the queue no longer holds it back (`ts/src/api/runner-hub.ts:135`, `ts/tests/e2e/runner-exit-and-start.test.ts`).
- Call 22's promise that one silent runner never blocks a root's chain holds only up to the 90-second `lost`: a chain waits that long behind a start sent to a runner that says nothing (`ts/src/api/runner-starts.ts:4`).
- Call 23: the runner waits 75 seconds for a cloud ID, not 60, still below the server's 90 (`ts/src/runner/cloud-start.ts:8`).
- Call 24: at most two cloud follow-up processes run at once on a runner, across every cloud session (`ts/src/runner/daemon.ts:39`).
- Call 21: the runner halts a session's process group before it sends `exited` (`ts/src/runner/following.ts:70`).
- Revoking a machine, which no call covered, closes its link and stops each local session placed on it with the sessions below, and leaves cloud sessions live, since they run off the machine (`ts/src/api/machines.ts:16-22`).
- Call 13: a folder is mapped to one project only, and no mapped folder may sit inside another, compared by real path (`ts/src/runner/command.ts:46-96`).
- Call 15: each denied write has an `Edit(**/<path>)` rule beside `Edit(<path>)`, since a relative rule is anchored to the session's folder (`ts/src/runner/agent-claude.ts:49-54`).
- A session ID live in one project is refused as a placement in another (`ts/src/store/placements.ts:84`).
- A `say` over the runner's bound is answered `declined` and does not count as junk (`ts/src/runner/junk.ts:42`).
- The server's stop lets requests in flight finish for up to 5 seconds (`ts/src/api/serve.ts:22`).

### Cloud forms, verified on Claude Code 2.1.332

- The start prints three lines ended by a carriage return and newline, `Created cloud session: <title>`, `View: https://claude.ai/code/session_<id>?from=cli&m=0`, and a Resume line, then exits 0; a folder not recorded as trusted shows the trust question and waits (`2026-11-28-lodge-server-runner/realbin-probes.md`, last section).
- A follow-up through a pipe, from an empty folder that is no repository, with a text starting with `-`, answers one line of JSON with `ok`, `session_id`, and `url`; a malformed ID exits 1 with `ok` false.
- The runner reads the ID from the View line only, ignores a View text inside a title, and refuses when a title's carriage return puts a second ID on a line of its own (`ts/src/runner/cloud-forms.ts`, `ts/tests/runner/agent-cloud-guards.test.ts`).

### Unverified

- The Stop hook's cloud marker (K5, `ts/src/hook/report.ts:17`).
- The Stop payload's `session_id` and `last_assistant_message` in a cloud session (K6, `ts/src/hook/report.ts:52`).
- That a project token set as the environment's network secret reaches lodge, and the allowed domain (`ts/src/core/cloud-setup.ts:12-13`).
- The CLI's error for a malformed ID names a second form, `cse_…`; `CLOUD_ID` (`ts/src/core/runner-frames.ts:38`) and `VIEW` (`ts/src/runner/cloud-forms.ts:18`) accept only `session_…`, so a cloud ID of that form would be refused as `no-cloud-id` until both are widened.

Model: section 12 written on Opus 5.5 at the last merge.
