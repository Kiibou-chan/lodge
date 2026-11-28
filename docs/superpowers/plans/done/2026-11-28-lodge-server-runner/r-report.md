# Step 4, wave 2, slice R: runner config, registration, and the command

Model: Opus 5.5 (one agent, no subagents).
Worktree `server-runner-r`, branch `server-runner-r`, from 86227aa.

**This changes the plan's call 3**: after the fix round, `lodge runner register <server-url>` reads the machine code from standard input (one line; a prompt on a terminal, a pipe otherwise), and a code given as an argument is refused unsent (coordinator's ruling on review I-1).

## Progress

- Briefs read (common brief, plan sections 2, 3, 5, 6, 7, slice R, wave reports).
- Commit 71ec537: `serverUrl` moved to `ts/src/core/server-url.ts`, cli's settings call it (one URL rule for `.lodge.toml` and `runner.json`).
  Failing first: `SyntaxError: Export named 'serverUrl' not found in module '.../src/core/index.ts'`.
- `ts/src/runner/config.ts` (`RunnerError`, `RunnerConfig`, `parseConfig`, `configPath`, `FolderSettings`); `tests/runner/config.test.ts`, 44 cases.
  Failing first: `SyntaxError: Export named 'configPath' not found in module '.../src/runner/index.ts'`.
- `ts/src/runner/config-file.ts` (`readConfig`, `writeConfig`, `isFolder`, `NoConfig`); `tests/runner/config-file.test.ts`, 11 cases.
  Failing first: `SyntaxError: Export named 'writeConfig' not found in module '.../src/runner/index.ts'`.
- `ts/src/runner/register.ts`, `ts/src/runner/command.ts`, `ts/tests/runner/runner-io.ts` (test harness), `tests/runner/register.test.ts` (15), `tests/runner/command.test.ts` (12).
  Failing first: `SyntaxError: Export named 'runnerCommand' not found in module '.../src/runner/index.ts'`.
- `folderSettings` in `ts/src/cli/settings.ts`, exported by `#cli`; `tests/runner/folder-settings.test.ts` (7).
  Failing first: `SyntaxError: Export named 'folderSettings' not found in module '.../src/cli/index.ts'`.
- `ts/src/main.ts` dispatches `runner`; `tests/e2e/runner-help.test.ts` (2).
  Failing first: exit 2 with `lodge: error: argument COMMAND: invalid choice: 'runner'`.
- Commit 683a483 pushed; gate next.

## Calls made

- **One URL rule.** cli's `.lodge.toml` URL check moved verbatim to `core/server-url.ts` (`serverUrl`), used by cli's settings and by `parseConfig` and `register`, so the folder check D makes (config server against `.lodge.toml` server) compares two values normalised by one function; `\s` became `[\p{White_Space}﻿]` for core's portable-pattern rule (same set). Cost if wrong: none in behaviour; a merge touching `cli/settings.ts`'s `serverPlace` conflicts.
- **`RunnerIo.version`** added beside the plan's fields: `register` must check `Lodge-Version` and the runner has no other way to know its own version. Cost if wrong: one field.
- **`folderSettings` lives in `cli/settings.ts`** (exported by `#cli`), and `main.ts` passes it as is, instead of a lambda written in `main.ts`, so the plan's adapter tests can import it. It catches `CliError` only (which `readRegular` makes of every fs failure). Cost if wrong: none; a lambda in main would be untestable.
- **`readConfig(path, owner = process.getuid())`**: the optional second parameter lets a test refuse "a file of another owner" without `chown`. Callers use one argument as the plan gives. Cost if wrong: one test needs a root-owned file instead.
- **`readConfig` opens with `O_NOFOLLOW` and checks the open descriptor** (`fstat`: regular file, owner, `mode & 0o077 === 0`), so a link is refused and the check and the read are of one file. It refuses any group or other bit, write included, not only read. Message: `<path> can be read or written by other users; run chmod 600 <path>`.
- **`writeConfig` chmods the config folder to 0700 each time**, also when it existed wider; the temporary file is `<path>.<16 hex>.tmp`, opened `wx` at 0600, fsynced, renamed, and removed on failure.
- **`register` writes a default agent** `claude-code` with the absolute path `which("claude")` finds (main passes `Bun.which`) and mode `default` on a first registration, or no agent when none is found (no verb sets agents, and call 15 names `default` as the default); a re-registration keeps the earlier config's projects, agents, and limit and replaces server, machine, and token. It reads an existing config before sending the code, so an unreadable or open config does not spend a code. Cost if wrong: one line to drop the default.
- **`add-project` takes an absolute folder only** (`give the folder as an absolute path`), since `RunnerIo` has no working folder; it normalises a trailing slash, and an already mapped folder is reported and kept once.
- **`add-project` also checks the folder's `.lodge.toml` through `folderSettings`** and refuses one that names no server, another server, or another project, with a sentence naming both; D repeats the check at start (call 13). Cost if wrong: she must write `.lodge.toml` before mapping the folder.
- **Config shape**: `projects`, `agents`, and `limit` are optional in the file (defaults `{}`, `{}`, 2); `limit` is a whole number from 1 to 64; the token must be `lodgem_` and lower-case base32 characters; `cloud`'s mode must be `""` (P's reading); every error is `runner.json: <key> …` from `parseConfig` and `<path>: …` from `readConfig`, and none quotes the token.
- **Exit codes**: 0 done, 2 for usage and every refusal; `--help` or `-h` anywhere prints the help.
- **Coordinator's ruling 1 (I-1)**: the code comes from standard input, never an argument; an argument is refused before standard input is read. Cost if wrong: the verb's form changes back, with its help, its tests, and the e2e.
- **Coordinator's ruling 2 (M-1)**: the config folder is created, narrowed, and written to once before the code is read; a write that still fails after the exchange names the machine to revoke. Cost if wrong: one empty folder created by a register that is then refused.
- **Coordinator's ruling 3 (M-3)**: null-prototype objects for `projects` and `agents`, plus `Object.hasOwn` in `add-project`. Cost if wrong: none in R; a `RunnerConfig` built outside `parseConfig` still has the plain prototype, so D must use `Object.hasOwn`.
- **Coordinator's ruling 4 (M-4)**: `O_NONBLOCK` on the config's open, refusing anything not regular. Cost if wrong: none known on Linux for a regular file.
- **Coordinator's ruling 5 (M-5)**: no element after the first of `executable` may start with `-`. Cost if wrong: an agent that needs a fixed flag must be wrapped in a script.
- **Coordinator's ruling 6 (M-6)**: `serverUrl` answers the origin. Cost if wrong: messages show the lower-case, punycode form rather than what she typed.
- **Coordinator's ruling 7 (M-8)**: per-file `afterAll(cleanupProjects)` in all 35 e2e files, with a guard test. Cost if wrong: 35 two-line edits to revert.
- **Coordinator's ruling 8**: Minors that are a few lines fixed, the rest recorded under "Fix round".
- **The `RunnerError` class is in `runner/config.ts`**, with `NoConfig` (missing file) in `config-file.ts`, used by `register` to tell "no config yet" from a refused one.

## Gate

`flock heavy.lock sh scripts/check-ts.sh` at 683a483: exit 0; biome, tsc, depcruise, knip clean (knip's known "Refine entry pattern" hint only); `bun test` 2932 pass, 0 fail across 260 files.
e5d5d39 after it changes only test cleanup (the helper's `afterEach` in an imported module never ran, leaving 107 folders under `/tmp`, all removed); on it biome, tsc, knip, `tests/runner` (92 pass), and `tests/structure` (272 pass) are clean; the whole gate was not rerun.

Commits: 71ec537, 683a483, e5d5d39 on `server-runner-r`, all pushed.

## Not done

- No runner verb sets agents or the limit; she edits `runner.json` (mode 0600 stays, since editors keep a file's mode) or the default `claude-code`/`default` agent from `register` serves.
- `README.md` and the guide do not mention `lodge runner`; the plan names no doc for R.
- The plan's `RunnerConfig` lists no field for the Claude Code folder or the config folder; L's `LocalStart.configFolder` is `dirname(configPath(...))`, which D builds.

## Also seen

- `ts/tests/runner/runner-io.ts`: Bun does not run an `afterEach` registered in an imported helper module; `tests/e2e/project.ts:18` registers `afterAll` the same way, so its cleanups may not run either (unchecked; the `/tmp` count after a full run would tell).
- `ts/src/api/page.js` (M) names `lodge runner register`; R kept that verb name, so the page needs no edit.
- `ts/src/cli/settings.ts` `namedServer`'s pattern still holds `\s` (cli is not under core's portable-pattern rule); its result goes through `serverUrl`, so the rule is one.
- `readConfig` follows no link for the file but does follow links in the folders above it (`~/.config` as a link is common); the 0700 chmod is on the `lodge` folder only.
- An `http://localhost` server is accepted for `register` as `.lodge.toml` accepts it (d-1zmfdr); `localhost` resolving elsewhere through `/etc/hosts` is the same residual the command already has.

## Fix round

Done at d2fc32b, pushed; model Opus 5.5 throughout.
Gate (`flock … sh scripts/check-ts.sh`, log kept outside the repository): exit 0; Biome, tsc, depcruise, and knip clean; `bun test` 2955 pass, 0 fail, 262 files, 26.44 s (wall 13 min 15 s, most of it waiting for the lock).
Slowest of this slice's test files alone: `tests/runner/register-wire.test.ts` 348 ms, `tests/e2e/runner-help.test.ts` 286 ms, `tests/runner/command.test.ts` 137 ms.

- I-1 (ruling 1): `register <server-url>` reads the code from standard input; a code as an argument is refused before anything is read or sent.
  Failing first: `register_refuses_a_code_given_as_an_argument 0`, "Expected: 2 Received: 0" (the code was sent and registered).
- M-1 (ruling 2): `checkWritable` creates and narrows the folder and opens and removes a `wx` file before the code is read; a write failing after the exchange names the machine to revoke.
  Failing first: `register_names_the_machine_to_revoke_when_the_write_fails_after_the_exchange`, received "EEXIST: file already exists, mkdir '…/xdg/lodge'".
- M-2: a re-register prints "this replaces machine m-… on <server>; revoke it on that server's lodge page"; projects are still kept across servers (left for the author).
- M-7: the first register resolves `claude` through `which` (main passes `Bun.which`) and stores the absolute path, or leaves `agents` empty.
- M-3 (ruling 3): `parseConfig` builds `projects` and `agents` as null-prototype objects, so `config.projects[name]` on a parsed config is undefined for `constructor` and every other `Object.prototype` name; `add-project` also checks `Object.hasOwn`.
  Failing first: `parse_config_lookups_by_a_name_never_reach_the_object_prototype`, "Received: [class Object]".
  For slice D: look up with `Object.hasOwn(config.projects, name) ? config.projects[name] : undefined`; a config from `parseConfig` is already safe, but a `RunnerConfig` built anywhere else (a test, a spread `{ ...config.projects }`) has the plain prototype again.
- M-4 (ruling 4): `readConfig` opens with `O_NONBLOCK` as well, so a FIFO or a device is opened at once and refused as "not a regular file".
  Failing first: `read_config_refuses_a_fifo_without_waiting_for_a_writer` hung until `timeout 15` killed the run (exit 143).
- M-5 (ruling 5): `executable` may hold no element after the first that starts with `-` ("agents.<kind>.executable may not hold flags; the runner passes them"); `[interpreter, script]` still passes.
  Failing first: `parse_config_refuses_the_agent` for `--dangerously-skip-permissions` and `-s danger-full-access`, "expect(received).toBeInstanceOf(expected)" (accepted).
- M-6 (ruling 6): `serverUrl` answers `parsed.origin`, so case, a default port, punycode, and a trailing backslash all compare equal; cli's settings tests pass unchanged.
  Failing first: `server_url_accepts "https://Lodge.Example.ORG"`, "Received: \"https://Lodge.Example.ORG\"".
- Ruling 7 (review M-8): `tests/e2e/project.ts` exports `cleanupProjects`, which empties `cleanups` as it runs, and all 35 importing test files register `afterAll(cleanupProjects)`; `tests/e2e/cleanup.test.ts` fails for any file that makes a project without it.
  Failing first: with `id.test.ts` and `guide.test.ts` at their old text, the guard listed both.
  Measured: `id`, `guide`, and `search` under a fresh `TMPDIR` left 0 `lodge-e2e-` folders (the review counted 7).
- M-9: `runner-help.test.ts` is one spawn, `runner register https://lodge.invalid` with an empty line on standard input, which shows main wires standard input and `XDG_CONFIG_HOME`; help and list are unit cases.
  Failing first, with main's `readCode` removed: exit 1 and a stack instead of exit 2 and the sentence.
- M-10: `tests/runner/register-wire.test.ts` issues a code through `world()`'s api handler and registers with that handler as `io.fetch`, no socket.
  It passed at once, as the review expected; renaming the answer's `token` field in `register.ts` made it fail ("Expected: 0 Received: 2").
- Ruling 8, the other Minors: "is not a folder" and "does not answer as a lodge server" now say what to do; an `unlink` failing in `writeConfig`'s clean-up no longer hides the first error.
  Left: raw fs errors with a `code` still pass through `runnerCommand` as their own message (each needs its own sentence, more than a few lines); dropping project mappings when a re-register changes server (M-2's second half) is the author's call.

### Also seen in the fix round

- `/tmp` holds about 37,700 `lodge-*` folders from other runs (20,651 `lodge-structure-`, 10,152 `lodge-e2e-`, 5,628 `lodge-git-test-`, 1,323 `lodge-hook-command-`), none `lodge-runner-`; left alone, since other agents may be using them; `lodge-structure-` and `lodge-git-test-` look like leaks of the same kind as M-8.
- On a terminal the pasted code is echoed while she types it; the prompt path in `main.ts` (`machine code from the lodge page: ` on standard error) has no test, since only a pseudo-terminal would show it.
