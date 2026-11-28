Counts: Blocking 0, Important 1, Minor 10

# Review of slice R (server-runner-r at e5d5d39), security first

Model: Opus 5.5 (one agent, no subagents).
Base 86227aa; diff read in full; probes run in a detached scratch worktree at e5d5d39 (removed at the end), against the real code with temporary folders, and one loopback `Bun.serve` for the two fetch probes.

## Findings

### I-1 · Important · The machine code sits in the process list for about 270 ms, and another user of the machine can spend it first

Handle: `ts/src/runner/command.ts:88-90` (`register <server-url> <code>` takes the code as an argument), from the plan's call 3.
Input: another local user polls `/proc/*/cmdline` (mode 0444; this machine mounts `/proc` without `hidepid`) for `lodge runner register`, and posts the code to `machine-register` before her runner does.
Measured: a probe spawned `bun src/main.ts runner register http://127.0.0.1:<port> SECRETCODE-12345` against a loopback server; the code was readable in `/proc/<pid>/cmdline` 2 ms after the spawn, and the request reached the server at 273 ms, so the whole start-up of `main.ts` is the race window.
What happens: the attacker receives a machine token for her account under the label she chose on the page; her own register fails with "the machine code is wrong, spent, or expired"; she asks for a new code with the same label and now has two machines called, say, "laptop".
A start she sends to the attacker's one delivers the brief and the session token to the attacker (section 5, "What the machine token grants").
With a loopback server (K2's set-up, and any one-machine install) the attacker reaches the server trivially; over the Funnel too.
This contradicts section 5's "Another user of the machine sees the cloud brief in the process list for a few seconds and nothing else".
Fix: take the code on standard input (`lodge runner register <server-url>`, then one line read from stdin, so a pipe and an interactive paste both work), or from an environment variable (`/proc/<pid>/environ` is 0400); a third argument is refused with a sentence saying how to pass the code.
The verb's form is the plan's (call 3, R's Produces), so this goes to the author too.

### M-1 · Minor · A write failure after the exchange spends the code and leaves an unexplained machine on the server

Handle: `ts/src/runner/register.ts:84-91`; the message comes from `command.ts:117-118`.
Input: `XDG_CONFIG_HOME` names a folder she cannot write (probe: a folder at mode 0500).
Measured: exit 2, one fetch made, and the only line is `lodge runner register: EACCES: permission denied, mkdir '…/ro/lodge'`.
What happens: the server holds a registered machine whose token is gone; she is told neither that the machine exists nor to revoke it, and the line is not a sentence naming what to do (section 7).
The builder's pre-read covers an unreadable or open config, not an unwritable folder.
Fix: before the exchange, create and narrow the folder and open and remove a `wx` temporary file in it, so a folder that cannot take the config refuses before the code is sent; if `writeConfig` still fails after the exchange, say `registered m-… but could not write <path>; revoke m-… on the lodge page and register again`.
Test: a read-only config folder gives no request.

### M-2 · Minor · A second register replaces the machine silently, and the earlier machine stays live on its server

Handle: `ts/src/runner/register.ts:85-91`, `command.ts:91-93`.
Input: `register https://lodge.example.org C1`, then `register https://other.example.org C2` (or the same server with a new code).
Measured: the second run prints the same three lines as the first; nothing names the replaced `m-abc234`.
What happens: the earlier machine keeps its keys on its server and is never revoked; if the earlier `runner.json` was ever copied (a backup, a dotfiles commit), that copy still connects as a runner.
The kept `projects` were checked against the old server's `.lodge.toml`; D's start check (call 13) catches the mismatch, so this is not a widening, only a surprise.
Fix: when an earlier config exists, print `this replaces machine <id> on <server>; revoke it on that server's lodge page`; consider dropping `projects` when the server changes, since every mapping was checked against the other server.

### M-3 · Minor · A project named `constructor` crashes `add-project`, and the config's plain objects will trap D's lookup

Handle: `ts/src/runner/command.ts:50` (`config.projects[project] ?? []`), with the objects built at `ts/src/runner/config.ts:47` and `:79`.
Input: `lodge runner add-project constructor /some/folder` (`constructor` matches `PROJECT_NAME.pattern`).
Measured: `runnerCommand` throws `TypeError: mapped.includes is not a function`, since `config.projects["constructor"]` is `Object.prototype.constructor` on a config that does not map it, and `command.ts:117` rethrows any error without `code`, so `main.ts`'s top-level await fails with a stack.
D will look up `config.projects[start.project]` with a name the server sends; the same lookup gives a function there, and a `for … of` over it throws in the daemon.
Fix: build `projects` and `agents` in `parseConfig` with `Object.create(null)` (or as `Map`s) and look up with `Object.hasOwn`; a test with `constructor`.

### M-4 · Minor · `readConfig` blocks for ever on a FIFO at the config path

Handle: `ts/src/runner/config-file.ts:25` (`O_RDONLY | O_NOFOLLOW`).
Input: `mkfifo -m 600 <config folder>/runner.json`.
Measured: `readConfig` on it had not returned after 5 s (`timeout` exit 124).
The `fstat` check that would refuse it runs only after the open, which waits for a writer.
Anyone who can write her config folder can plant one, a session with Bash included; `lodge runner serve` (W) would hang at start rather than refuse.
Fix: add `constants.O_NONBLOCK` to the flags; the `isFile` check then refuses it; a test with `mkfifo`.

### M-5 · Minor · The config's `executable` accepts flags, so the mode allow-list `parseConfig` enforces can be bypassed from the same file

Handle: `ts/src/runner/config.ts:66-71`.
Input: `"claude-code": { "executable": ["claude", "--dangerously-skip-permissions", "--allowedTools", "Bash"], "mode": "default" }`.
Measured: `parseConfig` accepts it unchanged, and L spawns `[...executable, "-p", …]`.
What happens: call 15's "No bypass flag is ever passed" and the file's own mode check become decorative for any writer of `runner.json`.
This is a tripwire, not a boundary: whoever writes `runner.json` can name any executable, so the file is a full trust root either way; but the file already refuses a wrong mode for this very reason, and a session that gets one `cp` past K3's open question (whether `acceptEdits` approves file-moving Bash) would more likely add a flag than write a script.
Fix: refuse any element after the first that starts with `-` (`agents.<kind>.executable may not hold flags; the runner passes them`); the fake agents' `[process.execPath, <path>]` form still passes.

### M-6 · Minor · `serverUrl` answers the URL as typed, so add-project refuses a folder that names the same server differently

Handle: `ts/src/core/server-url.ts:26` (`return url.replace(/\/$/u, "")`), compared at `ts/src/runner/command.ts:60`.
Input: `register https://Lodge.example.org …`, then `add-project work <folder>` whose `.lodge.toml` has `url = "https://lodge.example.org"`; likewise a `:443` port, punycode against a Unicode host, or a trailing backslash.
Measured: `serverUrl` answers `https://Example.COM`, `https://example.com:443`, `https://bücher.example`, and `https://example.com\` unchanged (the last is accepted, since `new URL` reads the backslash as the path `/`).
What happens: a false refusal naming two URLs she reads as one; D's start check will refuse the same way.
No false acceptance follows, since equal strings are one server.
Fix: answer `parsed.origin` (lower-case host, default port dropped, punycode, backslash gone); cli's existing settings tests and `server-url.test.ts` show whether anything relied on the typed form.

### M-7 · Minor · The default agent `["claude"]` is resolved through `PATH` at every start

Handle: `ts/src/runner/register.ts:90`.
What happens: whichever folder comes first on the runner's `PATH` chooses the next session's executable; `~/.local/bin` and `~/bin` are often first and writable by any session with Bash.
Same trust class as M-5, but a default rather than her choice.
Fix: resolve with `Bun.which("claude")` at register and store the absolute path, or leave `agents` empty with the existing `list` hint when none is found.

### M-8 · Minor · `tests/e2e/project.ts` leaks a temporary folder and a listener for every e2e file after the first in a run (outside R's diff)

Handle: `ts/tests/e2e/project.ts:18-21` (`afterAll` registered in the helper module), `:186-196` (the folder and the listener pushed onto `cleanups`).
The builder's diagnosis is half right: Bun does run hooks registered in an imported module, but only for the first test file that imports it in a process; later files get the cached module and register nothing.
Measured with a probe (a helper registering `afterEach` and `afterAll`, two test files importing it): file a alone ran both hooks; a and b in one `bun test` ran them for a only.
Measured on the real e2e: under a fresh `TMPDIR`, `bun test tests/e2e/id.test.ts` left 0 `lodge-e2e-` folders; with `guide.test.ts` and `search.test.ts` added it left 7; `/tmp` is a RAM disk, and about 35 e2e files import `project.ts`.
`cleanups` is also never emptied.
Fix: export the clean-up and register `afterAll` in each importing test file (as e5d5d39 does for the runner tests); a pre-existing leak, for whichever round next touches `tests/e2e`.
R's own fix holds: `tests/runner` with `runner-help` and `server-url` (121 tests, 7 files) under a fresh `TMPDIR` left nothing.

### M-9 · Minor · `runner-help.test.ts` spawns the entry twice, and the second case is a unit case

Handle: `ts/tests/e2e/runner-help.test.ts:33-40`.
Measured alone: 847 ms for 2 tests (each spawn loads all of `main.ts`); every other R file runs in 119 to 147 ms.
The second case (list before register) is covered by `command.test.ts` (`add_project_before_register_says_to_register`, `config_lives_under_the_home_config_without_xdg`); what only the entry proves (`home` and `env` wired in `main.ts`) is one spawn's worth.
Fix: one spawn per path (section 6): the `--help` case alone, or a single `list` spawn checking the message, which also shows `main` passed `XDG_CONFIG_HOME`.

### M-10 · Minor · No test runs `register` against M's real handler, so the wire form is only the harness's copy

Handle: `ts/tests/runner/runner-io.ts:26-31` (`registered()` writes the answer by hand); the real one is `ts/src/api/http.ts:52-55` with `toWire` of `registerMachine`'s result.
What happens: a change in M's answer (a field rename in `Machine`, in `toWire`) passes every R test and breaks registration.
I read the two shapes and they agree today.
Fix: one test that passes the in-process api fetch handler (over the fake accounts, no socket) as `io.fetch`, issues a code, and registers; I did not check which existing helper builds that handler most cheaply.

## The builder's calls

- **One URL rule.** Sound, and no copy is left: `cli/settings.ts` `serverPlace` and `namedServer` (through `serverPlace`), `runner/config.ts`, and `runner/register.ts` all call `serverUrl`; `api/setup.ts:30-48` is a different job (the server's own origin, refusing IP literals), not a copy.
  "Same set" is not exact: enumerating every code point, `[\p{White_Space}﻿]` also refuses U+0085 (NEL), which `\s` does not; the old rule then refused it at `new URL` (probed), so the function's answers are unchanged.
  See M-6 for the typed-form answer.
- **`RunnerIo.version`.** Sound; needed for `Lodge-Version`.
- **`folderSettings` in `cli/settings.ts`.** Sound; `readSettings` reads exactly `<folder>/.lodge.toml` with no upward search, so a parent's file is never used.
- **`readConfig(path, owner)`.** Sound as a test seam.
- **`O_NOFOLLOW` and `fstat` on the descriptor.** Sound: the check and the read are of one open file, so a swap between them gains nothing, and a link at the last component is refused (`ELOOP`).
  Links in parent folders are followed and the folder is not checked, which is right for `~/.config` as a link; a hard link planted by another user fails the owner check, and the kernel's `protected_hardlinks` stops linking her files.
  Missing `O_NONBLOCK` (M-4).
- **`writeConfig` chmods the folder each time.** Sound; `wx` refuses a planted link at the temporary name, which is random anyway; `chmodSync` follows a link, so a `lodge` folder that is a link to a 0755 folder of hers was narrowed to 0700 in a probe, which is arguably what she wants.
- **Default agent at the first register.** Sound as call 15's default; see M-7.
- **Re-register keeps projects, agents, and limit.** Sound for the same server; see M-2.
- **Reads the existing config before sending the code.** Sound, and tested; it does not cover an unwritable folder (M-1).
- **`add-project` takes an absolute folder only.** Sound.
- **`add-project` checks `.lodge.toml`.** Sound and stricter than the plan; see M-6.
- **Config shape, limit 1 to 64, token pattern, error wording.** Sound; no message quotes the token (tests check it), and every printed refusal goes through `oneLine` at `command.ts:118`.
- **Exit codes.** Sound.
- **`RunnerError` in `config.ts`, `NoConfig` in `config-file.ts`.** Sound.
- **`redirect: "error"`.** Verified beyond the harness: a loopback server answering 307 made Bun's `fetch(new Request(…, { redirect: "error" }))` throw `UnexpectedRedirect` after one request, so the code goes nowhere else; the unit test only checks that the flag is set.

## Correctness against the plan

R adds no event kind, no migration, and no actor, so `WORK_ITEM_EVENTS`, `heads.rev`, and `rebuild` are untouched.
`main.ts` dispatches `runner` before `server` and `cli`, outside the grammar and `TOP_HELP` (call 29); the rest of its diff is re-indentation.
The plan's listed tests for R all exist and pass (121 tests across R's files and `server-url`, run here).

## For the author

- I-1 changes the plan's verb form (call 3, R's Produces): the code would come from standard input, not an argument.
- `runner.json` is a full trust root (M-5, M-7): whoever writes it chooses the next session's executable; refusing flags and resolving `claude` at register are tripwires, and the boundary is call 15's deny list and `default` mode, as the plan says.
- Whether a re-register to another server should keep the project mappings (M-2).

## Also seen

- `ts/src/runner/config.ts:72-74`: `parseConfig` accepts Codex `workspace-write`, which call 15 says the runner refuses until K4; X or D must refuse it at start, or `parseConfig` could refuse it now.
- `ts/src/runner/command.ts:47`: `isFolder` follows links and the mapped path is stored unresolved, so a mapped path that is a link can later point elsewhere; D's `.lodge.toml` check bounds it; storing `realpathSync(folder)` would remove it.
- `ts/src/runner/command.ts:55-58`: a folder whose `.lodge.toml` is malformed (an `http://` remote URL, say) is told it "names no lodge server", since `folderSettings` answers null for both, as the plan asks; only the wording could change.
- `ts/src/runner/command.ts:49-66`: read, then `folderSettings`, then write, with no lock; two concurrent `add-project` or `register` runs lose one change.
- `ts/src/runner/config-file.ts:64-81`: no `fsync` of the folder after `rename`, so a crash can lose the new config; an `unlinkSync(temporary)` that throws in the catch hides the original error.
- `ts/src/runner/config-file.ts:37`: without `process.getuid` every file is refused as another user's; Linux only, the plan's scope.
- Error texts that are not one sentence naming what to do (section 7): `<folder> is not a folder` (`command.ts:47`), `<url> does not answer as a lodge server` (`register.ts:44`), and every raw fs error passed through at `command.ts:117-118`.
- `ts/src/cli/files.ts:57-79` (`readRegular`, pre-existing): a FIFO at `.lodge.toml` blocks `folderSettings`, as its comment says; a `.lodge.toml` that is a link to another repository's file is followed.
- `ts/src/cli/settings.ts:55` (pre-existing): the project pattern is written out again instead of `PROJECT_NAME.pattern` from core; `namedServer` at `:63` keeps `\s`, harmless since `serverPlace` then applies `serverUrl`.
- Shell history keeps the code of I-1 too: spent after a successful register, live for 15 minutes after a refused one.
- `add-project` takes `/` or her home folder if it holds a matching `.lodge.toml`; a refusal or a warning for those two would cost one line.
- Test time: R's five unit files run in 119 to 147 ms each; only `runner-help.test.ts` passes 800 ms (M-9); no sleep, real timer, or polling in R's tests.
