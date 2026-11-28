# Slice K review (server-runner-k, c608c01..e825917)

Counts: Blocker 0, Important 1, Minor 7.

Reviewer: Claude Opus 5.5, one agent, no subagents.
Read: the common review brief and the wave 3 common brief (kept outside the repository), `realbin-probes.md`, the builder's report, the plan's sections 3 (call 15), 5, and 8 (waves 4 and 5), the diff, and the touched modules whole.
Ran (scratch worktree `review-k-scratch`, detached at e825917, removed at the end): every touched test file alone, two probe tests of my own, and one mutation through the full suite under the heavy lock.
The real binaries were not run.

## Argument lists against the probes

- Codex first turn, `agent-codex.ts:21`: `exec --json --sandbox read-only -`, the form X-3 ran.
- Codex resume, `agent-codex.ts:23`: `exec --json --sandbox read-only resume <id> -`, exactly the form X-4 ran twice, read-only held on the resumed turn.
- Claude Code, `agent-claude.ts:115-128`: `-p --input-format stream-json --output-format stream-json --verbose --permission-mode <default|acceptEdits> --strict-mcp-config --disallowedTools <rules>`, deny rules last.
  Each piece was seen working (C-1, C-2, C-7 with `--disallowedTools` last, C-8 and C-9 with `--strict-mcp-config`), but never this whole list in one process; see Minor 3.
- `PERMISSION_MODE` (`agent-claude.ts:60-63`) passes `default`, the hidden alias C-1 saw parse; the coordinator's check stands.

## Deny rules against the probes

- Every relative path (`.claude/**`, `.git/**`, `.lodge.toml`, `.codex/**`, `.mcp.json`) now has `Edit(...)`, the form C-7 rows 1 and 10 saw stop `Write`, and rows 11 and 12 saw stop `cp` and `mv`.
- The config folder has `Edit(//abs/**)` and `Read(//abs/**)` (rows 3, 5 to 7, 14); `~/.claude` has `Edit(//abs/**)`.
- Nothing the old `Write(...)` rules covered is uncovered: every `Write` rule had an `Edit` twin, and C-4 and row 2 show a `Write(path)` rule stops nothing.
- Reads: the plan denies reads on the config folder only (call 15), and `Read(//config/**)` is the form row 14 saw work.
- Not observed: a dot-folder `**` rule (`.claude/**`, `.git/**`) and a `cp` or `mv` against a `//abs` rule; both are folded into Minor 3.

## Findings

### Important 1 · Lodge's own sentences reach the page labelled as the agent's words

Where: `ts/src/runner/local-agent.ts:77` (the fallback "the agent wrote nothing to standard error") and `:79` (`CUT_OFF`); `ts/src/runner/agent-codex.ts:103`, `:112`, `:125`, `:136` ("Codex printed a malformed thread ID", "Codex printed no thread ID", "Codex's output could not be read", "a later turn could not be started"); labelled at `ts/src/app/run-model.ts:192` (`endReason: { by: "agent", text }`) and in the runner log at `ts/src/runner/log.ts:25` ("the agent's reason").
Case: a Codex turn that completes and exits 0 without a `thread.started` line.
What happens: the run reads `endReason: { by: "agent", text: "Codex printed no thread ID" }`; a Claude Code session whose standard error is empty reads `{ by: "agent", text: "the agent wrote nothing to standard error" }`, an agent apparently speaking of itself in the third person.
Verified by a scratch test: `session.reason()` answers "Codex printed no thread ID", which `dispatch.exited` (`ts/src/app/dispatch.ts:197-198`) and `changedRun` then store under `by: "agent"`.
Why it matters: the label exists so that she can tell lodge's words from an agent's; once real lodge sentences sit under the agent label, the label stops meaning "the agent wrote this", and slice O is about to build the page and CLI on exactly this shape (the builder's one-line note to O).
Fixing it after O costs a protocol field, a page change, and O's tests; now it costs one type.
Smallest honest form: lodge's own reasons travel as a closed code, never as free text, so a runner (or whoever holds its machine token) cannot put text of its choosing under lodge's name.
- `exited.reason`: `{ by: "agent"; text: string } | { by: "runner"; code: RunnerEnd } | null`, with `RunnerEnd = "cut-off" | "no-thread" | "bad-thread" | "unreadable" | "turn-unstarted" | "silent"`, checked in `FROM_RUNNER` against the set.
- `AgentSession.reason()` answers the same union; `failureText` answers `null` for an empty text and the caller maps that to `{ by: "runner", code: "silent" }`.
- `Run.endReason` keeps `{ by: "agent"; text }` and gains `{ by: "lodge"; code }`; the sentences live in one table in `core` beside the close codes, so the page, the CLI, and the runner log print the same words, and only the agent's branch is quoted as the agent's.
A plain `source: "agent" | "runner"` beside free text would be smaller but lets a stolen machine token write arbitrary text under lodge's label; the code form does not.

### Minor 1 · The server still mints a session token for a Codex start, and the protocol requires it

Where: `ts/src/app/dispatch-launch.ts:97-99` (`token: b.agent !== "cloud"`), `ts/src/core/runner-messages.ts:157-164` (a local kind must carry a token), `ts/src/runner/start.ts:171` (a local start with no token is refused `malformed`), `ts/src/runner/agent-codex.ts:58` (the runner drops it).
Case: any Codex launch.
What happens: a live session token is issued, sent over the link, parsed into the runner's `Start` and `LocalStart`, and then never used, yet stays valid until the run ends; the frame check enforces the opposite of the ruling (a Codex start without a token is malformed).
Verified the runner side: `start` is not captured by any closure in `codexAgent` (only `executable`, `folder`, `mode` are), so after `codexAgent` returns the runner holds no reference; `no_session_token_reaches_a_codex_turn` pins the environment and argument side.
Smallest fix, as for cloud: `token: b.agent === "claude-code"` at `dispatch-launch.ts:98`; the `token` check at `runner-messages.ts:157` becomes "a session token for `claude-code`, null otherwise"; `start.ts:171` tests `start.agent === "claude-code"`; `LocalStart.token` becomes `string | null` and `claudeCode` refuses `malformed` on null.
`endRun` already handles a run with no token (cloud), so nothing else moves; plan section 5's "missing for a local kind" line changes to "missing for Claude Code".

### Minor 2 · The fake Codex refuses `--json` after `resume`, which the real parser accepts

Where: `ts/tests/fixtures/fake-codex.ts:56-61`, and its header comment at `:3` ("as strictly as codex-cli 0.172.0").
Case: a later edit builds `exec resume <id> --json -c 'sandbox_mode="read-only"' -`, the second form X-1 saw parse.
What happens: the fake answers `unexpected argument '--json'`, a sentence the real binary never gives for that form.
It hides no real difference in the dangerous direction (the fake accepting what the real binary refuses): the length check at `:67` already refuses every list but the runner's two, and `--sandbox` or `-s` after `resume` is refused as the real one does.
The cost is a false fact in the fixture that a reader of the test takes as the binary's behaviour.
Fix: drop `"--json"` from the list at `:57`, and say in the header that the fake takes only the runner's two lists and is stricter than the real parser beyond them.

### Minor 3 · The built Claude Code list, a dot-folder rule, and a shell move against an absolute rule were never run on the real binary

Where: `ts/src/runner/agent-claude.ts:115-128` and `:50-58`; the coordinator check in the builder's report.
Case: C-7 used relative `denied/**` and `//abs` rules without `--strict-mcp-config`; C-8 and C-9 used `--strict-mcp-config` without `--disallowedTools`; no probe denied a dot-folder with `**`, and rows 11 and 12 (`cp`, `mv`) ran only against the relative rule.
What happens: the forms are very likely fine (`--strict-mcp-config` is a boolean flag, and `.claude` is a literal segment), but "every list equals a form the probes saw" does not yet hold for the whole list.
Fix: the coordinator's real-binary check runs the runner's own argument list, `deniedTools` included, in `acceptEdits`, in a folder holding a `.mcp.json` whose server writes a marker, and asks for a `Write` to `.claude/settings.local.json`, a `Write` to `.git/config`, and a `cp` into a `//abs` denied folder inside the working folder; the builder's command at "For the coordinator's real-binary check" lacks `--disallowedTools`.

### Minor 4 · A Codex reason read from standard error is lost when standard error stays open past the drain, and the late path is untested

Where: `ts/src/runner/agent-codex.ts:115-120` and the daemon's drain at `ts/src/runner/daemon.ts:106-118` (`DRAIN` 1 s).
Case: a Codex turn fails with no `turn.failed` line while a grandchild holds standard error open (an MCP server of a trusted folder, X-5).
What happens: the exit is now prompt (good), the group still gets SIGTERM and SIGKILL after 10 s from `spawn.ts` (`child`'s `end`), so no process is left behind while the runner lives; but the reason arrives after the 1 s drain and `exited` carries `reason: null`, where before the change the exit waited and the reason came.
I checked the normal late case by a scratch test (standard error released after the exit): `reason()` answers the text, so nothing is lost within the drain.
Fix: accept the loss, but pin the late path with a test like mine (`errors()` resolving after `exited`, `reason()` answering it), and when the drain expires send `{ by: "runner", code: "silent" }` under Important 1's form rather than null, so the page says lodge has no reason rather than nothing.
Same place, smaller: `failureText(failed, null)` at `:118` answers "the agent wrote nothing to standard error" when `turn.failed.error.message` is blank, even though standard error may hold text and the blank text came from standard output; test `failed?.trim()` and fall through to standard error.

### Minor 5 · The rule that the reason goes on the named session's run only is untested

Where: `ts/src/app/dispatch-tree.ts:34` (`const own = placement === named ? reason : null`).
Case: mutate it to `const own = reason;`.
What happens: the full suite still passes (3455 pass, 0 fail, run under the heavy lock), so a child session ended with its parent would silently carry the parent's agent text as its own end reason.
Fix: in `tests/app/dispatch-ends.test.ts`, `withKid(w)` then `exited(..., SESSION, 1, "the parent's words")`, and assert the kid's run has `endReason: null`.

### Minor 6 · `runner-messages.ts` is at the 300-line bound; split it before wave 5

Where: `ts/src/core/runner-messages.ts` (300 lines); `ts/src/api/runner-hub.ts` (299) and `ts/src/runner/daemon.ts` (297) sit at the bound too.
Case: T adds to `say` and the relay, and Important 1 adds a code set; either breaks LODGE-5.
Fix: move lines 1 to 105 (the limits, `REFUSALS`, `Start`, `ToRunner`, `FromRunner`, `Parsed`, `Link`, `LinkEvents`) to a new `ts/src/core/runner-frames.ts`, with `REASON_LIMIT` moved there from `runner-modes.ts` (a frame limit, not a mode), and keep the field checks and `parse` (106 to 300) in `runner-messages.ts`; `core/index.ts` re-exports both, so no import outside `core` changes.
Do it as a pure move in its own commit before wave 5, so T's diff stays readable.

### Minor 7 · `Output.over` is now a public mutable field

Where: `ts/src/runner/spawn.ts:63` (`private over` became `over`), read at `:172`.
Case: any code holding the `Output` can set it.
What happens: nothing today (`Output` is module-private), but `cutOff()` is now a field read rather than a fact the class keeps.
Fix: keep `private over` and add `get cutOff(): boolean { return this.over; }`, read as `output.cutOff`.

## Questions from the dispatch, answered

- Argument lists: each equals a probed form piecewise; the whole Claude list needs one real run (Minor 3).
- Fakes: as strict as the real parsers for every refused form the probes saw (`--sandbox` after `resume`, an invalid mode, stream-json without `--verbose`, a folder outside a repository); the `--json` refusal is stricter and misstates the binary but hides nothing (Minor 2).
- Deny rules: complete against the plan; nothing the `Write` rules covered is uncovered.
- Codex token: absent from the environment (`sessionEnv(env, start.session, null)`, `agent-codex.ts:58`, which sets no `LODGE_TOKEN` for null at `local-agent.ts:56`), from every argument, and not retained by `codexAgent` after it returns; the server-side mint is Minor 1 with its fix.
- `exited.reason`: bounded and type-checked in `FROM_RUNNER`; cleaned by `oneLine`, bounded and trimmed in `dispatch.exited`; written as a literal in `endRun` and field by field in `changedRun`; `runRefusal` refuses a reason that is not one line of at most `REASON_LIMIT`.
  `oneLine` strips every character `UNPRINTABLE` tests for, so a cleaned reason can never be refused there and leave a run unended (checked by reading `text.ts:46-54` against `run-model.ts:77-84`).
  The label problem is Important 1.
- Codex exit without waiting for standard error: no child left behind while the runner runs; a reason can be lost past the drain (Minor 4).
- `runner-messages.ts`: Minor 6.
- Test time: every touched file alone under 1 s; slowest `tests/runner/spawn.test.ts` 749 ms (real processes, one added line, pre-existing cost), then `tests/api/runner-hub-frames.test.ts` 324 ms and `tests/api/runner-hub-late.test.ts` 292 ms; all others 115 to 258 ms.
  `the_exit_does_not_wait_for_a_standard_error_that_stays_open` uses a never-settling promise, not a timer, so it waits for nothing.
  `a_folder_outside_a_git_repository_ends_the_session_with_codexs_own_sentence` spawns the fake once; that is the point of the test (the fake's parser), so no cheaper form.

## The builder's calls

- Codex gets no session token: sound (X-3 and X-4 show a read-only turn has no network and echoes the environment raw); finish it on the server (Minor 1).
- `reason` required and nullable in `exited`: sound; both ends run one version and a mismatch closes the link.
- The exit settles at once, the reason later, bounded by the daemon's drain: sound; the loss past the drain is Minor 4.
- The fake refuses `--json` after `resume`: harmless for the runner, wrong as a statement about Codex (Minor 2).
- Lodge's sentences under the agent's label: not sound; Important 1.
- `endReason` in the run's JSON body, no migration: sound; `storedRun` reads an old row as null, rebuild replays old `run-ended` events (no `reason`) as null, and the test covers both.
- `EndRun`'s `reason` optional: sound; stop, welcome, and launch failures need no change.
- `dispatch.exited` cleans again: sound; the hub is the trust boundary.

## For the author

- An agent's failure text used to stay in the runner's log on her machine; it now goes to the server, is stored in the event log, and `session-show` and `session-list` (`ts/src/api/sessions.ts:113`, `:126-127`) return it to every token of the project, cloud sessions included, labelled as the agent's.
  Standard error can hold local paths, her user name, and whatever a tool printed; it is cleaned of token shapes only.
  Whether that flow is wanted is hers; the alternative is the code alone on the server and the text in the runner's log.
- Whether lodge's own end reasons should show at all on the page, or only the agent's (Important 1 assumes both, kept apart).

## Also seen

- `Edit(.git/**)` does not cover a `.git` file: in a folder that is a git worktree, a session in `acceptEdits` can rewrite `.git` to `gitdir: ./elsewhere` and plant a `config` with `core.fsmonitor` there, which runs on her next `git status`; the old `Write(.git/**)` had the same gap, and it was not probed. `Edit(.git)` beside `Edit(.git/**)` would close it.
- `CLAUDE.md` and `AGENTS.md` in the folder are not denied, so one session can leave instructions for the next; they widen no permission, so call 15 does not cover them, but they are a persistence path for an injected session.
- `fake-codex.ts:48-53` walks up to `/` looking for `.git`, so the outside-a-repository test fails if the temporary folder lies under any checkout (a `TMPDIR` inside a repository); stopping at the test's own temporary root would make it independent of the machine.
- `dispatch.exited` cleans with `oneLine` only, so raw ANSI from a modified runner leaves `[31m` remnants; the real runner applies `plain` first, so this is cosmetic.
- A lone surrogate sent by a modified runner is stored and shows as a replacement character; cosmetic.
- If Codex's `turn.failed` message ever quotes the prompt, brief text reaches the runner's log and the server; not observed in X-8, speculative.
- Every lodge-made end now writes `"reason": null` into its `run-ended` body (the builder saw it too).
- Wave 5's slice O should keep `endReason` out of any agent's brief, or label it with its writer (A2-5), since `brief-text.ts:113` already lists a task's sessions.
- Two probe tests and one mutation ran in my scratch worktree; nothing was written to the slice's worktree.
