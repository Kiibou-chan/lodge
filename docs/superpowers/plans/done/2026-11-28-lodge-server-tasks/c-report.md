# Slice C, artefacts: build report

Branch `server-tasks-c` (off `server-tasks` 96c58f8), worktree `server-tasks-c`.
Commits: fa2d58d (app, store, api), 81013e0 (command line), b4251ff (fix round from `c-review.md`).
Model: Claude Opus 5.5 (`claude-opus-5-5`) for every step; no subagents.

## Built, per layer

- **app** (`ts/src/app/artefacts.ts`, new): `ArtefactKind` (mock, report, review, brief, other), `MAX_ARTEFACT_BYTES = 6_000_000`, the `Artefacts` port, `ProjectArtefacts` (add, list, show, get), `uploadTarget`, `artefactSizeProblem`, and the private `mayUpload` stand-in for B's `ownTask`.
  `write-attachments.ts` gives `plainNameProblem(name)`, used by both attachments and artefact names: not a plain name (`''`, `.`, `..`, `.git`, `/`, `\`, NUL); a control, format (bidi, zero-width), or separator character, or a lone surrogate; more than 255 bytes in UTF-8.
  Artefact names are NFC-normalised before the checks and the (task, name) lookup; two attachments one in NFC are attached twice.
  `writes.ts`: `mintUnused` prefix union gains `"a"`.
  `index.ts` exports the names; `tests/app/front-door.test.ts` extras list them.
- **store** (`ts/src/store/artefact-events.ts`, `ts/src/store/artefacts.ts`, new): event kind `artefact-uploaded`, its body = 4-byte big-endian header length, JSON header, raw bytes (the bytes stored once, nowhere else).
  Projection table `artefacts` (one row per version, no bytes); `versionBytes` reads the bytes back out of the event body by `seq`.
  `events.ts`: the kind is in `WORK_ITEM_EVENTS` (no `heads.rev` bump); `rebuild` clears and replays `artefacts`.
  `schema.ts`: migration 6 in this tree creates the table.
  `sqlite-store.ts`: `workItem("a-…")` answers `{ id, title: name }`, so `lodge ask a-…` works through T's code.
- **api** (`ts/src/api/artefacts.ts`, new): operations `artefact-add`, `artefact-list`, `artefact-show`, `artefact-get` on the existing POST operation route; `get` answers `{ artefact, version, bytes: base64 }` inside JSON. No GET route, no other media type (tested).
  `operations.ts` one spread line plus one dispatch line; `options.ts` gains `artefacts`.
- **cli**: `grammar-artefacts.ts` (verb group `artefact`: add, list, show, get), `artefacts.ts` (`runArtefact`), `files.ts` (`readBytes`, and `fileFailure` shared with `readExact`), `commands.ts` (one `case "artefact"`, `Io.writeBytes?`, `Io.terminal?`, `--out` in the local names).
  `add` refuses anything but a regular file (stat first) and reads at most the limit plus one byte (`Bun.file(path).slice(0, most + 1)`); `get` compares the bytes' sha256 with the recorded one and writes nothing on a mismatch, and without `--out` refuses when standard output is a terminal, before asking the server.
  `grammar-data.ts`/`grammar.ts`: one line each in the shared lists.
- **git** (`ts/src/git/write.ts`, new): `writeBytes(path | null, bytes)`, the only file writer (only git may write files); `null` = standard output.
  It creates exclusively (`flag: "wx"`), so an existing file or any link at the path is refused (`EEXIST`), and the CLI says `PATH exists already; get writes only a new file, so name another`.
- **main** (`ts/src/main.ts`): `SqliteArtefacts` built, tasks through `tasksCheckingArtefacts(database, clock, artefacts)` (in `ts/src/store/artefacts.ts`, tested in the store), `artefacts` in the options, `writeBytes` and `terminal: process.stdout.isTTY === true` in the CLI `Io`.
  The same factory in `tests/api/world.ts` and `tests/e2e/server.ts`; slice A's task module untouched.

Tests: `tests/app/artefacts.test.ts` (12), `tests/app/writes-attach.test.ts` (new name cases), `tests/store/artefacts.test.ts` (8), `tests/api/artefacts.test.ts` (10), `tests/cli/grammar-artefacts.test.ts`, `tests/cli/artefact-get.test.ts` (2: hash mismatch, terminal), `tests/git/write.test.ts` (2: the real writer, no replace, no link), `tests/e2e/artefacts.test.ts` (7, also passing against the compiled binary through `LODGE_E2E_BINARY`, 15/15 with `tasks.test.ts`).
  The e2e `Project` uses the real `writeBytes` from `#git` for `--out`; only standard output is captured by the fake.
  The rebuild test no longer empties the table by hand: with `ts/src/store/events.ts:143` removed it fails (four versions instead of two), with it it passes.
  Test-first: every new test was seen failing before its code, except the two M-6 API tests (outlives the task's end, another project's ID unreachable), which pin behaviour that already held and passed on first run.
`tests/api/tasks.test.ts` and `tests/e2e/tasks.test.ts` now build tasks from real uploads, since `a-000001` without an upload is now refused.
`tests/e2e/project.ts` gains `runBytes(...argv)` (standard output as bytes, read through `arrayBuffer()` into a `Uint8Array` in binary mode); `Result` is unchanged, so no existing `toEqual` moved.
`tests/store/database.test.ts`: the existing schema-version pins moved 5 → 6; no new test pins a count.

## Signatures other slices call

```ts
// app
export const MAX_ARTEFACT_BYTES = 6_000_000;
export interface Artefacts {
  artefacts(project: string, task?: string): Promise<readonly Artefact[]>;
  upload(project: string, actor: Actor, upload: ArtefactUpload): Promise<Artefact>;
  bytes(project: string, id: string, version: number): Promise<Uint8Array | null>;
}
new ProjectArtefacts(port: Artefacts, tasks: Tasks, ids, project: string, actor: Actor)
  .add({ task, name, kind, mediaType, bytes }): Promise<ArtefactAdded>
  .list(task: string | null): Promise<ArtefactListed>
  .show(id: string): Promise<Artefact>
  .get(id: string, version: number | null): Promise<ArtefactGot>
export function plainNameProblem(name: string): string | null;
// store
new SqliteArtefacts(database, clock)          // implements Artefacts
  .exists(project: string, id: string): Promise<boolean>   // SqliteTasks' artefactExists
export function tasksCheckingArtefacts(database, clock, artefacts: SqliteArtefacts): SqliteTasks;
// cli / git
export async function readBytes(path: string, most: number): Promise<Uint8Array>; // cli/files.ts
export async function runArtefact(command, call, out, write: WriteBytes, local, terminal: boolean): Promise<number>;
export function writeBytes(path: string | null, bytes: Uint8Array): void;    // #git, exclusive create
Io.writeBytes?: (path: string | null, bytes: Uint8Array) => void
Io.terminal?: boolean
```

## Merge notes

- **Migration renumbering:** the artefacts migration is 6 here; slice B takes 6, so at the merge this one becomes **7** and the existing pins in `tests/store/database.test.ts` go to the merged count.
- `mintUnused`'s prefix union in `ts/src/app/writes.ts:224` gains `"a"`; B adds `"r"` on the same line: a union.
- Upload permission: B's `ownTask(actor, task)` replaces the body of `mayUpload` in `ts/src/app/artefacts.ts` (one function, private). The stand-in reads `(actor as { session? }).session`; tests use a hand-built `agent(role)` plus `session: { id, task } | null`.
- Grammar: `artefact` is one entry in `GROUPS` and one `TOP_HELP` line in `grammar-data.ts`, one `| ArtefactCommand` and one `"artefact"` in `grammar.ts`; `tests/cli/grammar.test.ts` and `tests/e2e/help-lists-every-command.test.ts` gain `artefact`.
- `ts/src/app/threads.ts` untouched (275 lines).

## Calls made, each with its cost if wrong

1. One event kind, `artefact-uploaded`, binary body (header + raw bytes), not base64 in JSON. Wrong → a codec change in `artefact-events.ts` plus a rebuild; no data model change.
2. A second upload of the same name to the same task is the next version, found in the store transaction by (task, name); the minted ID is then unused. Wrong → add an explicit `--to a-…` option; the store keying changes in one place.
3. A new version keeps the artefact's kind; a different `--kind` is refused. Wrong → drop one check in `uploadTarget`.
4. Size limit 6,000,000 bytes per version (base64 of it stays under 8 MB in a request). Wrong → one constant, plus the help text in `grammar-artefacts.ts`.
5. The media type is a label only, default `application/octet-stream`, up to 100 printable ASCII characters; nothing is ever served under it. Wrong → a stricter regex.
6. The name rules live in `plainNameProblem`, so attachments gain them too (no existing test broke): no control, format, or separator character, no lone surrogate, at most 255 bytes in UTF-8 (the attachment rules stated no length). Wrong for attachments → split the new clauses into an artefact-only function beside it.
   Artefact names are stored in NFC; attachment names are stored as given and only compared in NFC for the duplicate check, since the decision's `attachments:` list must match them exactly. Wrong → normalise attachments too, which changes stored file names.
7. The `mayUpload` stand-in lets a session upload to its exact task only (not its children); a person, or an agent without a session, may upload anywhere. Wrong → B's `ownTask` decides anyway once merged.
8. `list` without a task lists the whole project; upload to a done task is allowed. Wrong → one filter or one state check in `ProjectArtefacts.add`.
9. Types live in app, not core. Wrong → a move; nothing in core needs them yet.
10. `get --out` writes through `writeBytes` in the git package, because only git may write files (d-x6f9za); `Io.writeBytes` is optional and its absence is a CLI error. Wrong → drop `--out` and write to standard output only.
    No `--force`: an existing path is refused. Wrong → one flag choosing `"w"` over `"wx"`.
11. `add` stats first (regular file, size), then reads at most limit + 1 bytes through `Bun.file(...).slice`, because `openSync` with a bounded `readSync` counts as file writing under the calls rule (`ts/tests/structure/calls.ts`). Between stat and read a swap to a device is still bounded by the slice. Wrong → nothing beyond a second check; the server checks again.
13. `get` hashes the decoded bytes in the CLI and writes nothing on a mismatch. Wrong → one comparison to drop.
14. `get` without `--out` refuses a terminal (`process.stdout.isTTY`), before any request. Wrong → drop the check; `Io.terminal` goes with it.
12. A failed `--out` write reports `PATH: cannot be written: REASON`, reusing the read error text. Wrong → one string.

## Gate

`sh scripts/check-ts.sh` on b4251ff's tree (load average 25 to 42, slice B building beside it): biome, tsc, depcruise, knip clean; `bun test` 2403 pass, 3 fail, all timeouts.
- `tests/api/challenge-limit.test.ts` timeout (allowed).
- `tests/e2e/binary.test.ts` `beforeAll`: `bun build --compile` takes just over 5 s here (5.04 s alone right after); the reviewer measured about 1 s on base under CPU-only load, so this is this machine's disk and memory pressure, not the change.
- `tests/structure/repository.test.ts` `repository_has_no_violations` timed out at 5.8 s; run alone just after, `tests/structure` passes 225/225 in 6.8 s.
The run before found one real violation (`openSync` in `readBytes` counted as file writing), fixed by reading through `Bun.file`.
The compiled binary of this tree passes `tests/e2e/artefacts.test.ts` and `tests/e2e/tasks.test.ts` through `LODGE_E2E_BINARY` (15/15).

## Also seen

- `ts/tests/e2e/binary.test.ts:10`: the compile in `beforeAll` runs under bun's 5 s default; on this machine under load it takes just over 5 s. Worth a longer hook timeout, or the gate fails for reasons outside the change.
- `ts/src/store/events.ts:144` (M-5, not built): `rebuild` selects every event with its body at once, so its peak memory grows with every artefact version ever uploaded (reviewer: 60 uploads of 6 MB, 661 MB before, 964 MB peak). `rebuild` is called by tests only today. Cost: once wired to a real database, a rebuild after a year of uploads may need gigabytes; paging the replay by `seq` (about 64 events per query) in the same transaction fixes it, about 10 lines.
- `ts/src/store/tasks.ts:22-23` (slice A): `artefactExists` defaults to `async () => true`; making it required is the merge's (five test sites need the argument; `tasksCheckingArtefacts` already passes it).
- `ts/tests/structure/calls.ts:187-201`: `main.ts` is not exempt from "file writing outside git", so the CLI's byte writer had to live in `#git`; a writer that is not about git now sits there.
- `ts/src/cli/guide.md`: the guide does not mention artefacts yet; an agent learns `lodge artefact` only from `lodge -h`.
- `ts/.*.bun-build`: temporaries that `bun build --compile` (from `binary.test.ts`) leaves in `ts/` when killed by the timeout; deleted after each run, never committed; a `.gitignore` line would keep them out for good.
- `ts/src/cli/commands.ts` is at 190 of 300 lines after the artefact case.
