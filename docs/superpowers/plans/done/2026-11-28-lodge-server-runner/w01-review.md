# Step 4, waves 0 and 1 (P, M): review

Model: Opus 5.5 (one agent, no subagents).
Diff `96c58f8..be9fee5` in `server-runner` (6c5ca04 wave 0, 8a11279 P, be9fee5 M).
Scratch only under `/tmp/s4rev/` (`git archive` copies of both commits with `node_modules` symlinked, probe scripts); nothing written to the worktree.

## Gate

`export PATH=<tools>/bin:$PATH && sh scripts/check-ts.sh` at be9fee5: exit 0, 2493 pass, 0 fail; Biome 75 infos, no errors; depcruise clean; knip only the hint "tests/fixtures/*.ts no matches".
No load timeouts this run.

## Vector

Recomputed with Python `hashlib`/`hmac` (UTF-8 bytes, keys as lowercase hex text): all four equal the plan's (`1127704d…f398`, `427f06bf…270a`, `5e6f3b47…00bf`, `1e9c429f…eb07`).
P pins all four (`ts/tests/core/runner-proof.test.ts:5-8`); M pins `server` and `check` with the same text (`ts/tests/app/machines.test.ts:13-14`).

## Counts

Blocking 0, Important 2, Minor 13.

## Blocking

None.

## Important

### I1 · The runner's call confinement matches text, and `Bun` aliasing passes every rule

`ts/tests/structure/calls.ts:132-135`, `:171-193` (spawning, `Bun.Terminal`, `new WebSocket`, `Bun.file`) key on `node.getText()` being exactly `Bun.spawn`, `Bun.Terminal`, `WebSocket`.
`runner` is not a pure package, so the identifier `Bun` is allowed there, and each of these gives no violation (probe `/tmp/s4rev/rules.test.ts`, run against `callViolations` at be9fee5):
- `src/runner/daemon.ts`: `Bun["spawn"](x);` → `[]`
- `src/runner/daemon.ts`: `const { spawn } = Bun; spawn(x);` → `[]`
- `src/runner/daemon.ts`: `const B = Bun; B.spawn(x);` → `[]`
- `src/runner/daemon.ts`: `new Bun["Terminal"](x);` and `const { Terminal } = Bun; new Terminal(x);` → `[]`
- `src/runner/daemon.ts`: `new globalThis.WebSocket(x);` and `const W = WebSocket; new W(x);` → `[]`

The same gap exists for `git`, `cli`, and `api` today, but `runner` is the package whose purpose is to spawn, and F-2 ("each confined to one module") is what section 5 leans on for "no shell anywhere"; L (`spawn.ts`) and D (`daemon.ts`) are wave 2 and 3, so the rule should be tight before they are written.
Smallest fix, additive, in `calls.ts` with plant tests in `runner-calls.test.ts`:
- in `runner`, report an identifier `Bun` unless its parent is a `PropertyAccessExpression` whose `expression` it is ("Bun only by property access");
- in `runner`, report the identifiers `globalThis` and `WebSocket` (outside type positions) outside `src/runner/websocket-link.ts`, not only `new WebSocket`.

### I2 · The plan still writes `ok` results that the ok-literal rule refuses in `core` and `app`

`ts/tests/structure/calls.ts:96-110` refuses any object literal with an `ok` property in `core` and `app` outside `src/core/check-state.ts`; a type literal passes, so the plan's signatures compile and only their construction fails.
P therefore built `Parsed<T>` as `{ kind: "parsed"; message } | { kind: "refused"; why }` (`ts/src/core/runner-messages.ts:83-85`), while the plan's P block (`2026-11-28-lodge-server-runner.md:535`) still says `ok`, and H2 and D are briefed from that block.
G's `StartVerdict` (`:823-829`) is in `app` and will be refused the same way when G constructs `{ ok: true, … }`.
Smallest fix, in the plan before wave 2's briefs:
- `:535` → `export type Parsed<T> = { readonly kind: "parsed"; readonly message: T } | { readonly kind: "refused"; readonly why: string };`, and H2 and D read `parsed.kind === "parsed"`.
- `:823-829` → `export type StartVerdict = | { readonly kind: "allowed"; readonly starter: string; readonly parent: string | null; readonly root: string; readonly depth: number; readonly machine: string | null; readonly mode: string; readonly flag: boolean; readonly hold: boolean } | { readonly kind: "refused"; readonly why: string };`, the same discriminant name as `Parsed` and `StartAnswer` (`kind`), and every reader of `mayStart` (H1, S, O, and B's caller if B's `mayStart` already answers `ok`, a preflight item) tests `verdict.kind === "allowed"`.
- D's `CloudAgent.start` (`:931`) is in `runner`, which the rule does not cover; `kind: "started" | "refused"` there too keeps one shape across the protocol, optional.

## Minor

### m1 · M derives the machine keys a second time instead of using P's functions

`ts/src/app/machines.ts:33-38` computes `hash("lodge server key:"+token)` and `hash(hash("lodge runner key:"+token))` through api's `hashSecret`; P's `serverKey`, `runnerKey`, `keyCheck` (`ts/src/core/runner-proof.ts`) are the same derivation, and `app` may import `core`.
The plan kept M off P only because they were parallel in one wave; on one branch they are now two implementations of the key derivation, held equal only by the two pinned vectors.
Fix: `machineKeysFor(token)` → `{ server: serverKey(token), check: keyCheck(runnerKey(token)) }`, drop its `hash` parameter; keep M's literal vector test.
Same file, `base32` (`:16-29`) copies `issueSetupCode`'s encoder (`ts/src/api/setup.ts:18-36`); one shared function in `core` would do both.

### m2 · Unknown-machine indistinguishability holds only within one server process (H2's, the plan's claim)

Not built in waves 0 and 1: the per-process `s` and the challenge for an unknown machine are H2's.
What P and M give is right for it: `machineKeys` answers null for unknown and revoked alike (`ts/src/store/accounts.ts:189-193`), so H2 cannot treat them differently.
What still shows, for the plan's section 5 and H2's brief:
- Across a restart: a known machine's challenge for a fixed nonce is stable (`HMAC(kS, nonce)`), an unknown one's changes with the new `s`; anyone who probes one ID with one nonce before and after a restart learns whether it exists. Revocation likewise changes a known ID's answer. Call 5's "neither the challenge nor the close tells which machine IDs exist" is true per process only. Fix: draw `s` once and keep it in the store (one account event), or write the residual into section 5.
- Timing: the revoked path parses a row's JSON and the unknown path finds none (microseconds, `accounts.ts:191`); on `hello`, H2 must run `keyCheck` and `sameText` against a dummy check for an unknown machine, or the close comes one hash sooner. H2's test list does not ask for that; add it to H2's brief.
- `sameText` leaks only length, always 64 here.

### m3 · Lists in frames are unbounded and may repeat

`live` (`ts/src/core/runner-messages.ts:128-131`) accepts any number of `r-` IDs up to the 2 MiB frame (about 190 000), duplicates included; H1's `welcome` will act per entry.
Fix: cap `live` at a small number (the session limit is 2 by default; 256 is generous) and refuse duplicates, with two refusal tests.
`say.text` has no limit of its own beside the frame while `brief` has 1 MiB; harmless on standard input, and cloud length is C1's, so only worth a line in C1's brief.

### m4 · The session-token pattern accepts a leading `-`

`TOKEN = /^[A-Za-z0-9_-]{1,256}$/u` (`runner-messages.ts:102`): a start whose `token` is `--dangerously-skip-permissions` parses (probe `/tmp/s4rev/probe.ts`).
Today the token goes only into `LODGE_TOKEN` (call 16), so it is not a flag; but it is the one server-chosen string P lets through with flag shape.
Fix: `^[A-Za-z0-9][A-Za-z0-9_-]{0,255}$` (or `^lodge_` plus the alphabet once B's format is known), one refusal case.

### m5 · `REFUSALS` can fall behind `Refusal`

`runner-messages.ts:11-35`: `satisfies readonly Refusal[]` checks that each listed string is a `Refusal`, not that every `Refusal` is listed; a reason added to the type and not to the list typechecks, and that runner's `refused` frames are then dropped as malformed.
Fix: `const REFUSALS = ["malformed", …] as const; export type Refusal = (typeof REFUSALS)[number];`.

### m6 · The terminal-option rule misses a quoted key, an options variable, and a spread

`calls.ts:174-183` looks for an object-literal argument with a property whose name text is `terminal`.
Probe in `src/git/a.ts`, where spawning is allowed: `Bun.spawn(x, { "terminal": t })`, `const o = { terminal: t }; Bun.spawn(x, o)`, `Bun.spawn(x, { ...o })` → all `[]`.
Fix: compare the name's `.text` for identifiers and string literals, and outside `spawn.ts` refuse a spawn call whose options argument is not an object literal or contains a spread.

### m7 · The shell tripwire is exact-text only

`calls.ts:74`, `:138-139`: `"/bin/sh"`, `"zsh"`, `"-lc"`, and `` `${""}sh` `` pass in `src/runner/daemon.ts` (probe).
The plan calls it a tripwire, not the guarantee, and the builder named `-cx`; still, `/bin/sh` is the likeliest real slip.
Fix: match `/^(?:.*\/)?(?:ba|da|z|k|c|tc)?sh$|^-[a-z]*c[a-z]*$/u` on string literals and template heads.

### m8 · Deep nesting is handled but not pinned, and a non-`SyntaxError` escapes `parse`

Bun's `JSON.parse` takes 10^6 nested arrays without throwing (probe: `parseFromRunner("[".repeat(1e6)+"]".repeat(1e6))` → `frame: not an object`; inside a field → `x: unknown field`), so today nothing escapes.
But `parse` rethrows anything not a `SyntaxError` (`runner-messages.ts:225-226`), so an engine that answers deep input with `RangeError` would throw out of the hub's message handler.
Fix: one test per parser with 10^6-deep input in the frame and in a field, expecting `refused`.

### m9 · No test that machine registration logs nothing secret

Nothing logs the code or the token today (`mappedError` logs only unexpected errors; `Conflict` names only the ID), but no test captures `options.log` around `machine-code` and `machine-register` (success, wrong code, expired code) and checks for the code and the token.
Fix: one test in `ts/tests/api/machines.test.ts` with a capturing `log`.

### m10 · A spent code and a failed add are two transactions

`ts/src/app/machines.ts:62-72`: the code is spent, then `addMachine` runs; an ID collision (30 bits, `Conflict`, answered 409 to the public caller) or a crash between them burns the code with no machine.
Negligible odds; either one transaction for spend and add, or retry `mintId` on `Conflict`.

### m11 · The cross-origin test for `machine-code` checks the wrong table

`ts/tests/api/machines.test.ts:203-216` asserts `machines()` is empty after the refused request; for `machine-code` the effect to rule out is an issued code, which that assertion does not see.
Fix: assert `machine_codes` is empty too.

### m12 · `authenticate` refuses the machine token by table only

Section 5 (`:330`) says "by prefix and by table"; the builder chose table only and pinned it on every operation (`machines.test.ts:164-177`), a reasonable call.
Fix: either one prefix check in `ts/src/api/auth.ts` naming the machine token in its error, or edit section 5 to say "by table".

### m13 · Socket and network rights in `runner` are only half confined

`new WebSocket` is confined in `runner` and free in every other package, and `fetch` is free everywhere in `runner` (the builder named the latter).
Section 5's "the runner has no operation that reads a file and sends it" would be held by a rule: `fetch` in `runner` only in R's io module, and `new WebSocket` outside `runner/websocket-link.ts` refused in every package, as the terminal rule already is.
Additive; plant tests as for I1.

## Done lines and tests

- Wave 0: `runner-calls.test.ts` run against the 96c58f8 `calls.ts` fails 9 of 13 (every new refusal and the allowed-module case); the 4 that pass are the refused spawn, `$`, file, and rename cases in `daemon.ts`, which the old rules already refused, as the plan says. New `imports.test.ts` against the 96c58f8 depcruise config fails `runner_io_in_its_module` and `runner_importing_api_or_cli`. Not vacuous.
- P: mutations in a scratch copy: dropping the byte measure of the frame limit fails one test; every refusal of the plan's list has a case. Replacing `sameText`'s body with `a === b` passes all tests: constant time is not unit-testable, accepted.
- M: dropping the revoked check in `machineKeys` fails 3; dropping the expiry check fails 2; superseding only setup codes fails 1; not stripping spaces in the code hash fails 1. Removing the non-object guard in the `machine-register` branch of `http.ts` fails nothing (see Also seen).
- M's Done line ("the person gets a code, and the machine is listed after `machine-register`") is `ts/tests/api/page-machines.test.ts`, driven through the page script; seen.
- Sizes: largest new module `runner-messages.ts` at 252 lines; front doors and layers clean under the gate.

## Also seen

- `machine-register` with a non-object JSON body: the guard at `ts/src/api/http.ts:54` has no test (mutation passes).
- `process.binding("spawn_sync")` passes every rule in every non-pure package (pre-existing).
- Codes are not normalised for Crockford's look-alikes (`O`→`0`, `I`/`L`→`1`), as for setup codes; a mistyped code is refused.
- `exited.code` accepts `1e308` (`Number.isInteger`); `Number.isSafeInteger` with a range would match an exit status.
- `welcome.machine` is checked through `isId("d-"+rest)` (`runner-messages.ts:166-169`); an `isMachineId` beside `mintId` would say what it means.
- `hello.version` accepts a leading `-`; it is only compared and named in a close reason, so harmless.
- `machine-register` is public without a rate limit, per call 3 (100-bit codes, newest only); each try costs one setup read and one row read.
- The builder's note on `account-events.ts`: the first delete on a spent code is redundant once the whole table is deleted.
