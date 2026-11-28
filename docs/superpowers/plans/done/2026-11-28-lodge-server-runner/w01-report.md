# Step 4, waves 0 and 1 (P, M): build report

Model: Opus 5.5 (one agent, no subagents), build and fix round.
Branch `server-runner` in `server-runner`, from `96c58f8`.
Plan: `../2026-11-28-lodge-server-runner.md`.
Review answered: `w01-review.md` (I1, I2, m1, m3 to m13; m2 is H2's, below).

Commits:
- `server-runner`: 6c5ca04 (wave 0), 8a11279 (P), be9fee5 (M), b6f94da (fix round), all pushed.
- `server-plans`: 919bf4f (I2, the plan file only), pushed.

## Baseline gate at 96c58f8

`sh scripts/check-ts.sh`: 2346 pass, 2 fail, the two known load timeouts (`tests/api/challenge-limit.test.ts`, the `tests/e2e/binary.test.ts` compile hook).

## Wave 0

Built as section 8 writes it, with the runner rules tightened by the fix round:
- `ts/tests/structure/table.ts` and its pin `table.test.ts`: `runner: ["app", "core"]` after `hook`, `runner` appended to `main`'s list.
- `ts/package.json` `#runner`; `ts/src/runner/index.ts` empty; `confinedTree` in `imports.test.ts` gains `src/runner/index.ts` and `import "#runner"` from `main`.
- `ts/knip.json` entry `tests/fixtures/*.ts` (knip prints the expected hint "Refine entry pattern (no matches)", exit 0).
- `.dependency-cruiser.cjs`: the two `pathNot`s as the plan gives them.
- `ts/tests/structure/calls.ts`: spawning allowed in `src/runner/spawn.ts` beside `git`; `Bun.file` and every write form allowed in `src/runner/config-file.ts`.
- `ts/tests/structure/runner-rules.ts` (new, so `calls.ts` stays at 247 lines) holds the runner rules, each refusing:
  - in `runner`, `Bun` other than as `Bun.x` read as a callee, a tag, or the object of a further access ("Bun only by direct property access in runner"): `Bun["spawn"]`, `const { spawn } = Bun`, `const B = Bun`, `const s = Bun.spawn` all refused, `spawn.ts` included;
  - in `runner`, `globalThis` and `global` ("globalThis in runner");
  - in `runner`, `fetch` as a value ("fetch in runner outside RunnerIo"); `io.fetch` and `typeof fetch` stay allowed, so R takes it through `RunnerIo`;
  - `WebSocket` as a value outside `src/runner/websocket-link.ts`, repository-wide (core, app, store, and git already refuse it under their own messages); no existing code broke, so the confinement is repository-wide as the review asked;
  - outside `src/runner/spawn.ts`, in every package, `git` included: `Bun.Terminal`, `Bun["Terminal"]`, `const { Terminal } = Bun`, and a `terminal` key in a spawn's options, plain, quoted, or computed ("pseudo-terminal outside runner/spawn.ts");
  - outside `src/runner/spawn.ts`, spawn options that are not object literals or contain a spread ("spawn options not an object literal outside runner/spawn.ts"); options are every argument after the first, or the first when it is not an array literal;
  - in `runner`, `spawn.ts` included, a string or any template part matching `/^(?:.*\/)?(?:ba|da|z|k|c|tc)?sh$|^-[a-z]*c[a-z]*$/u` ("shell literal in runner"): shells by basename and `-c`, `-lc`, `-cx`.
- Type positions are skipped, so `let w: WebSocket` and `typeof fetch` pass.
- Tests: `ts/tests/structure/runner-calls.test.ts` holds the reviewer's five bypasses and the m6, m7, and m13 cases (28 new cases, each seen failing first), and an allowed case per exemption; three tests in `imports.test.ts` (child_process and fs refused elsewhere in runner, allowed in their module; runner importing `#api` or `#cli` refused, `#app` allowed).

Existing test inputs tightened by the new rules (no rule loosened):
- `calls.test.ts`: `Bun.spawn(x)` and `spawnSync(x)` became `Bun.spawn([x])` and `spawnSync([x])`, in the refused cli cases and the allowed git line, since a bare non-array argument now reads as options.
- `calls.test.ts`: `new WebSocket(x)` left the allowed cli, hook, and api lines, since WebSocket is confined repository-wide.

Choices made (each with its cost if wrong):
- `Bun` in `runner` may still be read as `Bun.env.HOME` or `Bun.x.y`; cost: a second hop (`Bun.a.b` as a value) would need one more rule, none exists in runner today.
- The shell pattern refuses any runner literal ending in a shell name after a slash, and any short flag group containing `c`; cost: a legitimate `-c`-like flag in R or D needs a named exemption.
- `process.binding` and `require` stay unconfined in runner (pre-existing, outside the review's list); cost: one more alias route a later rule closes.

## Slice P

Files: `ts/src/core/runner-messages.ts`, `runner-modes.ts`, `timers.ts`, `runner-proof.ts`, `project-name.ts` (moved from `app`), `ts/src/app/runner-hub.ts`, front doors `ts/src/core/index.ts` and `ts/src/app/index.ts`; tests `ts/tests/core/runner-messages.test.ts`, `runner-message-bounds.test.ts`, `runner-modes.test.ts`, `runner-proof.test.ts`, and the allowed-file and extras lists of both front-door tests.
Tests seen failing first, then passing; the four key functions equal the plan's vector, recomputed with Python `hashlib` and `hmac` before writing the test.

Signatures wave 2 calls: as the plan's P block, now including `Parsed<T>` in the `kind` form (`{ kind: "parsed"; message } | { kind: "refused"; why }`), which the plan carries since 919bf4f; H2 and D read `parsed.kind === "parsed"`.
Other deviations:
- `CLOUD_ID` carries the `u` flag, required of every `core` pattern by `unsafePattern`.
- `why` is `"<field>: <problem>"` (`"type: unknown"`, `"folder: unknown field"`, `"brief: missing"`, `"frame: over 2 MiB"`, `"frame: not JSON"`, `"frame: not an object"`).

Choices made (each with its cost if wrong):
- `PROJECT_NAME` moved to `ts/src/core/project-name.ts`; `app` re-exports it, callers unchanged. Cost: a merge that also edits `app/project-name.ts` conflicts as a rename.
- `start.mode` is checked against the kind (`MODES[agent]`, `""` for cloud), so a mode outside `MODES` is `malformed` before D's `mode-off`. Cost: D answers `malformed` for a mode no runner could hold.
- Brief limit 1 MiB of UTF-8 bytes for every kind; the 120 KiB cloud argument check is C1's.
- Session token `^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$`, version `^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$`: no token, ID, or version P accepts can begin with `-`; IDs and project names already could not. `runner-message-bounds.test.ts` tries `-x`, `--x`, and a dash in place of the first character on every start, started, say, and hello field that becomes an argument, an environment value, or a path. Cost: a B token starting with `_` or `-` would be refused until widened.
- `live` holds at most 256 distinct r- IDs (`LIVE_LIMIT`, above the runner's live limit by far). Cost: a runner with more sessions cannot say hello.
- `Refusal` is `(typeof REFUSALS)[number]`, so a reason missing from the list is a type error.
- Any error `JSON.parse` throws is "frame: not JSON"; Bun answers a 10^6-deep nesting without throwing, and the tests pin that it is refused in the frame, an unknown field, and a known field, plus a spied `RangeError`.
- Machine ID `m-` plus six ID characters, checked by `isMachineId` in `core/work-items.ts` beside `isWorkItemId`.
- Types with no reader until waves 2 and 3 (`Link`, `LinkEvents`, `Timers`, `OnlineMachine`, `StartAnswer`, `RunnerHub`, `HubEvents`) carry `/** @public */` for knip; the first consumer's slice drops the tag.

## Slice M

Files:
- `ts/src/app/accounts.ts` holds `Machine`, `MachineKeys`, and five `Accounts` methods.
- `ts/src/app/machines.ts` is new, and `ts/src/app/index.ts` exports it.
- In the store: `ts/src/store/accounts.ts`, `account-events.ts` (`machine-code-issued`, `machine-code-spent`, `machine-registered`, `machine-revoked`), `schema.ts` (migration 6: `machine_codes`, `machines`), and the `rebuild` list in `events.ts`.
- In the api: `ts/src/api/machines.ts` is new; `person.ts` gains two lines; `http.ts` gains the public branch before the refusal of unauthenticated calls; `auth.ts` refuses a `lodgem_` bearer; `setup.ts` uses core `base32`; `page.html` and `page.js` gain the Machines section.
- In core: `mintId` accepts `"m"`; `base32` in `core/text.ts`, shared by setup codes, machine codes, and the machine token.
- Tests: `ts/tests/store/machines.test.ts`, `ts/tests/app/machines.test.ts`, `ts/tests/api/machines.test.ts`, `ts/tests/api/page-machines.test.ts`, and `base32` and `isMachineId` cases in `ts/tests/core/ids.test.ts`. Edited: the three pins in `ts/tests/store/database.test.ts` (now 6), `ts/tests/app/fakes.ts` (`MemoryMachines`), the extras in `ts/tests/app/front-door.test.ts`, and the operation list in `ts/tests/api/page.test.ts`.

Each new test was seen failing first.
The test vector is written literally in `ts/tests/app/machines.test.ts`: `machineKeysFor("lodgem_testvector")` gives server `1127704d…f398` and check `5e6f3b47…00bf`, the values P pins.

Signatures that wave 2 calls are verbatim from the plan's M block, except for these deviations:
- **`machineCode` answers `{ code, expires }`, not `string`.** The api must answer both, and reading the clock twice could disagree with the stored expiry. Its only caller is M's api.
- **`spendMachineCode(hash, now, make)` answers `Machine | null`, and there is no `addMachine`.** One transaction locks both tables, checks the newest code and its expiry, builds the machine and keys from the code's label through `make`, refuses a taken ID with `Conflict` before writing, then appends `machine-code-spent` and `machine-registered`; a collision keeps the code. Cost if wrong: none outside M.
- **`machineCode` and `registerMachine` take `MachineAccounts`, `Pick<Accounts, "setup" | "issueMachineCode" | "spendMachineCode">`.** Every `Accounts` fits.
- **`machineKeysFor(token): MachineKeys`**, exported from `#app`, is `{ server: serverKey(token), check: keyCheck(runnerKey(token)) }`, P's functions, so there is one derivation.

Choices made (each with its cost if wrong):
- Code form: the setup code's, 20 Crockford base32 characters from 13 random bytes in groups of 5, hashed lower-case with dashes and spaces removed, valid for 15 minutes.
- Token: `lodgem_` plus 52 lower-case base32 characters from 33 random bytes (260 bits); it fits P's session-token pattern. Cost: R's stored format must accept it.
- `registerMachine` answers null before spending the code when the server has no setup.
- A newer machine code supersedes older ones, and spending the newest deletes all codes (the setup-code rule).
- `authenticate` refuses a `lodgem_` bearer with "a machine token serves only the runner's link, not operations" before reading any table, and the agent-token table never holds it; the test pins status and sentence on every case in `operation-cases.ts` plus `tokens`, `machines`, and `machine-code`.
- The label check moved into `checkLabel` in `ts/src/api/tokens.ts`, shared by tokens and machine codes; `tokens.ts` was not in M's file list.
- `person.ts` has two lines: `isPersonOperation` must include the machine operations, and the `machineOperation` call sits before `args.known`.
- The page text names `lodge runner register`; if R renames the command, the page needs one more edit.
- Further tests from the review: no log line holds a code (with or without dashes), the token, or the runner key across issue, a good register, a spent, a wrong, and an expired code (m9); the cross-origin refusal leaves `machine_codes` empty and the machine list unchanged (m11); `machine-register` answers 400 "the body is not a JSON object" to `[]`, a string, `null`, and a number.

## For H2's brief (review m2)

H2's brief must ask for:
- on a challenge for an unknown or revoked machine, a dummy `keyCheck` and a `sameText` comparison, so the unknown path costs what the known one does and its answer does not tell the two apart;
- a test or a section 5 line for restart and revocation: the server's challenge answers for a known ID change when the server restarts or the machine is revoked, so either the per-machine secret `s` is persisted in the store, or section 5 states the residual (a prober can tell a restart or a revocation from the answers).

## Gates

- Wave 0: 2364 pass, 2 fail, the two named load timeouts; each passed run alone.
- P: exit 0, 2467 pass.
- M: 2492 pass, 1 fail (`challenge-limit`, 5000 ms timeout), which passed alone.
- Fix round (b6f94da): biome, tsc, depcruise, and knip clean; 2540 pass, 2 fail, `challenge-limit` and the `binary.test.ts` compile hook, both 5000 ms timeouts at load average 18 to 30. Run alone at load 18 both failed again; with `--timeout 60000` both passed (8 s and 6 s); at load 12 both passed alone at the default timeout, twice, as they do at be9fee5. `tests/api/passkeys.test.ts` passed alone (25 pass).
- Stray `ts/.*.bun-build` files deleted after each run; none committed.

## Calls made

- `uv run --frozen --quiet lodge show`: none. The plan's text was enough.
- I did not run `lodge add`, a real `claude` or `codex`, or the network. Tests use `:memory:` databases and in-process `Request` objects only.

## Section 9 preflight

Most of it is for the coordinator, before wave 2, against step 2's B to F slices, which are not in this base (`96c58f8`).
One item is answered: `PROJECT_NAME` is in `ts/src/core/project-name.ts`, exported by `#core` and re-exported by `#app`.
The plan (919bf4f) gives every result type in `core` and `app` in the `kind` form (P's `Parsed`, G's `StartVerdict`, readers testing `verdict.kind === "allowed"`; D's `CloudAgent.start` too), and the preflight now checks what step 2's `mayStart` answers.

## Also seen

- `machine-register` is public and has no rate limit. A code holds 100 bits and works for 15 minutes, so guessing is not practical.
- In `account-events.ts`, `setup-code-spent` and `machine-code-spent` delete the spent row and then the whole table; the first delete is redundant. Left as it was.
- The page shows a code's expiry as a raw stamp; a friendlier form is O's to decide.
- `biome check` prints about 75 infos (`parsed["hook"]` → `parsed.hook` in `src/cli` and `src/api`), not errors; untouched.
- `bunx` is not on `PATH` here; `bun x biome` works.
