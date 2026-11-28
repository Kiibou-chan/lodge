# Review of slice C, artefacts (`server-tasks-c`, 96c58f8..81013e0)

Reviewer model: Claude Opus 5.5 (`claude-opus-5-5`), one pass, no subagents.
Scratch copies (git archive, no write to the worktree): a scratch copy (81013e0, gate), a scratch copy (96c58f8), a scratch copy (81013e0 plus probe tests in `ts/tests/probe/`).

Counts: Blocking 0, Important 1, Minor 6.

## Gate

`sh scripts/check-ts.sh` on the head copy: biome, tsc, depcruise, knip clean; `bun test` 2394 pass, 0 fail (log in the scratch copy).
`tests/challenge-limit` and `tests/e2e/binary.test.ts` both passed in that run.
Compiled binary (a scratch copy): `tests/e2e/artefacts.test.ts` and `tests/e2e/tasks.test.ts` through `LODGE_E2E_BINARY`, 13 pass.

Builder's claim that `binary.test.ts` times out on base too: not reproduced, not refuted.
On base 96c58f8, three runs at load average 15 passed 2/2; with 32 busy loops on 16 cores (load 18) `bun build --compile` took 1092 ms and the test passed 2/2.
The 5.07 s the builder measured was with slice B building beside it (likely disk and memory pressure, not CPU alone); I could not recreate that condition.
Since the compile writes `.bun-build` temporaries into `ts/` (three are untracked in the worktree), the hook's timeout is a pre-existing gate flake, not slice C's.

## Blocking

None.

## Important

### I-1 · The rebuild test does not test slice C's rebuild change

`ts/tests/store/artefacts.test.ts:125-136` deletes the `artefacts` table by hand before calling `rebuild`, so the line slice C added to `rebuild` (`ts/src/store/events.ts:143`, `await tx.deleteFrom("artefacts").execute();`) is never exercised.
Mutation run in the probe copy: with that line deleted, `bun test tests/store/ tests/api/artefacts.test.ts tests/e2e/artefacts.test.ts` gives 177 pass, 0 fail.
Without the line, `rebuild` on a live database silently doubles every artefact's versions, since `applyArtefactEvent` (`ts/src/store/artefact-events.ts:37-48`) numbers a replayed version as max + 1 rather than conflicting on the primary key; `an_upload_leaves_the_tree_revision_alone` (line 109) calls `rebuild` without the manual delete but checks only `heads.rev`.
This is the plan's Done line "`rebuild` restoring the bytes"; its test passes without the code.
Smallest fix: drop line 130 (`deleteFrom("artefacts")`) and line 131 from the test, so it reads `before`, calls `rebuild`, and expects `artefacts("storage")` to equal `before` (two versions, not four) and the bytes as now.

## Minor

### M-1 · Names may carry bidi controls, zero-width characters, lone surrogates, and any length

`ts/src/app/artefacts.ts:19` (`ONE_LINE = /[\p{Cc}\p{Zl}\p{Zp}]/u`) refuses C0, DEL, C1, and line separators, so ESC and CSI are refused (probe: `a\u001b[31m.html` and `a\u009b31m.html` answer 400).
It lets through `\p{Cf}` and `\p{Cs}`; probe `ts/tests/probe/probe.test.ts` in the probe copy, all answered 200:
- `"‮lmth.exe"` (right-to-left override; a terminal shows `exe.html`), `"a⁦b⁩.html"` (isolates), `"page​.html"` (zero-width space).
- `"x".repeat(300_000)`: a 300 000-character name, printed whole on every `list` line and as the thread title.
- `"café.html"` and `"café.html"`: two artefacts on one task whose lines look identical.
- `"a\uD800.html"` (lone surrogate, reachable through the API's JSON escapes, not argv): the event header keeps `a\ud800.html` but bun's SQLite binding stores `a𐀮html` in the projection, so the `(task, name)` lookup in `ts/src/store/artefacts.ts:171` never matches and every upload of that name is a new artefact (probe `probe2.test.ts`: two uploads, `a-444444` and `a-555555`, one version each), breaking "each upload is a new version".

The name never becomes a path (`get` writes only to `--out` or standard output), so the harm is limited to what `list`, `show`, `threads`, and the waiting list print.
Smallest fix: one more clause in `ProjectArtefacts.add`, `!name.isWellFormed() || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name) || [...name].length > 200`, with the same message family; NFC-normalising the name before the lookup is optional.
Attachments share `plainNameProblem` and the lone-surrogate case there already fails in `encodeUtf8`, so only the artefact path needs it.

### M-2 · `get --out` overwrites an existing file and follows a link without a word

`ts/src/git/write.ts:5` is `writeFileSync(path, bytes)`.
Probe (`ts/tests/probe/cli.test.ts`, compiled binary and in process alike): an existing `existing.txt` holding `keep me` is replaced by the 6 000 000 bytes, exit 0; `--out link.txt` where `link.txt` is a symlink overwrites the link's target, exit 0; `--out adir` (a directory) is refused, `cannot be written: Is a directory`, exit 2; a missing parent folder is refused, `No such file or directory`, exit 2.
The user named the path, so this is defensible (`curl -o` does the same), but the slice's own rule is "nothing is overwritten", and an agent running `get --out notes.md` in the repository clobbers a tracked file silently.
Smallest fix: `writeFileSync(path, bytes, { flag: "wx" })`, mapping `EEXIST` in `fileFailure` to "File exists"; add `--force` only if the author wants it.
Not changed: the write is not atomic (a failed write leaves a partial file).

### M-3 · `add` reads a special file without limit

`ts/src/cli/files.ts:21-24` checks `statSync(path).size` and then calls `readFileSync`.
For `/dev/zero`, a FIFO, `/dev/stdin`, or `/proc` files the size is 0, so the check passes and the read runs until memory runs out: a standalone bun probe (a scratch file `zero.ts`) under `ulimit -v 6000000` read `/dev/zero` for 2527 ms to 1353 MB RSS before `ENOMEM`.
The plan's "refused before sending" therefore holds only for regular files.
Smallest fix: open the file, `readSync` into a buffer of `most + 1` bytes, and refuse when it fills; or refuse anything that is not `statSync(path).isFile()`.

### M-4 · The real byte writer and the built-from wiring in `main.ts` have no test in the gate

The in-process e2e substitutes its own writer (`ts/tests/e2e/project.ts:73-76`), and `binary.test.ts` runs only `--version`.
Mutation run in the probe copy: `ts/src/git/write.ts` made a no-op and `main.ts`'s check replaced by `Promise.resolve(true)` together, full `bun test`: 2394 pass, 0 fail.
Both work today (compiled binary: 6 000 000 bytes piped through `get` came back equal; `tests/e2e/artefacts.test.ts` passes through `LODGE_E2E_BINARY`), so this is coverage, not a defect.
Smallest fix: have the e2e `Project` pass the real `writeBytes` from `#git` for the `path !== null` case, and leave standard output to the fake; the `main.ts` wiring stays covered only by the binary run, as the rest of `main.ts` is.

### M-5 · `rebuild` holds every artefact's bytes in memory at once

`ts/src/store/events.ts:144` selects every event with its body before replaying; call 14 puts each version's bytes in its event, and nothing is ever deleted (s-cf0qph), so the peak grows with everything ever uploaded.
Probe `ts/tests/probe/rebuild.test.ts`: 60 uploads of 6 000 000 bytes, RSS 661 MB before `rebuild`, 964 MB peak during it.
`rebuild` is called by tests only today (`git grep rebuild ts/src` finds only its definition and export), so this is a note for whoever wires it.
Smallest fix: page the replay by `seq` (for example 64 events per query) inside the same transaction.

### M-6 · Two small gaps in the tests against the plan

- No test shows an artefact outliving its task's end (s-er4t45): nothing in the code removes one, but no test uploads, marks the task done, and reads it back; one line in `tests/api/artefacts.test.ts` after a `task-done` would pin it.
- No API-level test reaches for another project's artefact by ID; the store test (`tests/store/artefacts.test.ts:90-108`) and the app's project-bound `show` cover it, and an agent token for `work` is refused on `elsewhere` (probe: 403, `this agent token is for project work`).

## Checked and sound

- Every upload is a new event and a new projection row; the bytes sit once in the event body (`occurrences` test, `tests/store/artefacts.test.ts:59`); nothing updates or deletes a row outside `rebuild`.
- Two concurrent first uploads of one name on one task give one artefact with two versions (probe `race`: `a-bbbbbb:2`).
- The hash is computed by the server from the bytes it stores (`ts/src/store/artefacts.ts:167`); no size or hash field is accepted (probe: `size` → 400 `unknown field size`).
- Server size handling: the existing 8 MiB reader bounds the body before parse (`ts/src/api/request-body.ts`); a 7 333 336-character body of valid base64 (5 500 000 bytes) is accepted in 95 ms; 8 000 000 `!` characters are refused as not base64 in 37 ms; base64 of 6 200 000 bytes is refused with the limit named.
  The decode happens before the size check, costing about 6 MB more per request, bounded by the body limit.
- Base64 check: `A===`, `AA==AA==`, `abc`, `ab=c`, `####`, `YQ` refused; `AB==` (non-canonical padding bits) accepted as one byte, harmless.
- Hostile bytes (ESC, BEL, quote, backslash, NUL, 0xFF) come back as `"G101MjsHIlwA//4="` inside JSON; `list` and `show` print no bytes; the media type is printable ASCII only.
- No GET route or other content type serves an artefact (`tests/api/artefacts.test.ts:160-180`, a guard test, passes by absence, which is its purpose).
- Authority: `mayUpload` (`ts/src/app/artefacts.ts:85-91`) is the one private function the merge swaps for `ownTask`, called once in `add`; `list`, `show`, and `get` go through the project-bound port; `get` with a task ID answers 404.
- `artefactExists` is wired through slice A's existing constructor parameter in `main.ts`, `tests/api/world.ts`, and `tests/e2e/server.ts`; `ts/src/store/tasks.ts` is untouched.
- `Store.workItem` answers an `a-` only in its project (`tests/store/artefacts.test.ts:166-174`).
- Events: `artefact-uploaded` is one exact entry in `WORK_ITEM_EVENTS`, so `heads.rev` is not moved (tested before and after `rebuild`); `touchHead` without a revision writes `rev = rev`, taking the write lock only.
- Export: the export reads the `files` table, never `events` by kind, so artefacts stay out.
- Structure: modules at most 158 lines (`commands.ts` 190); layers as the table allows (`store` and `cli` import `#app`, `cli` reads files only).
- The byte writer in `#git` is inside the rules as recorded, not a bent rule: d-x6f9za gives `git` the gitstore package's permission to write files, `main` neither writes files nor opens sockets (`docs/superpowers/plans/done/2026-11-02-lodge-server-api.md:29`), and `resolvePath` sits in `git` on the same reasoning.
  The package's name now covers one writer that is not about git; renaming the permission's home is the author's call, not this slice's.
- Commits carry the author identity and the trailer, and `origin/server-tasks-c` is at 81013e0.

## Also seen

- `ts/tests/e2e/project.ts:48-53`: in binary mode `new Response(child.stdout).bytes()` came back as an `ArrayBuffer` in this bun (probe printed `[object ArrayBuffer]`, `length` undefined), while `Ran.bytes` is typed `Uint8Array`; `toEqual` still passes, so nothing fails, but the type is not what runs.
- `ts/src/store/tasks.ts:22-23` (slice A): the `artefactExists` parameter defaults to `async () => true`, so any future `new SqliteTasks(database, clock)` in `src` accepts every `a-` silently; making it required at the merge would close that, and five test sites would need the argument.
- `ts/src/cli/artefacts.ts:58`: `get` does not check the downloaded bytes against the version's `sha256`; one comparison would catch a truncated or altered answer.
- `ts/src/cli/artefacts.ts:61`: `get` without `--out` writes raw bytes to a terminal when standard output is one, as `cat` does; refusing when `process.stdout.isTTY` (as `curl` does) would keep an agent-made file's escape sequences off a person's terminal.
- `ts/src/app/artefacts.ts:125` and `ts/src/store/artefacts.ts:170,180`: each upload reads the project's whole artefact projection three times; fine at this size.
- `ts/tests/store/database.test.ts:47,57,207`: the existing pins moved 5 to 6, which slice B also moves; the merge sets the final count, as the build report says.
- `ts/src/cli/guide.md` does not mention artefacts, as the builder reports.
- `ts/.18ec2dea31fdbdbd-00000000.bun-build` and two more untracked `.bun-build` files in the worktree, from compiles in `ts/`; worth a `.gitignore` line.
