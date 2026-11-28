# Slice T report: threads on things other than records

Branch `server-tasks-t`, last commit `fe60f64` (pushed), on base `c5632f3`.
The first, files-based design (commit `19072d1`) is fully replaced by `fe60f64`; the diff `c5632f3..fe60f64` is the slice.
Model: Claude Opus 5.5 for every step (build, tests, report).

## Storage design and why

Work-item threads are stored apart from the tree.
- New event kind `work-thread`, body JSON `{ id, about, text }`, `path` null; `text` is the thread's Markdown exactly as `writeThread` produces it.
- New projection table `work_threads(project, id, about, body, seq, primary key(project, id))`, migration 4 (`ts/src/store/schema.ts`, end of `MIGRATIONS`).
- Apply cases in their own module `ts/src/store/work-thread-events.ts` (`applyWorkThreadEvent`), called from the default branch of `applyEvent` before `applyAccountEvent`, the way `account-events.ts` is.
- `rebuild` clears `work_threads` and replays.

Decision between the two reviewers (builder's, with the coordinator's lean): own event kind and table, not files under `lodge/threads/`.
Reasons:
1. A file under `lodge/threads/` is in the tree, so every write bumps `heads.rev` and rejects a concurrent record publish; the files design needed a special case in the head bump anyway, plus filters in `load`, `checkState`, the export, and `lodgePathProblem`, four leaks to guard instead of none.
2. With its own table, the tree, `load`, `checkState`, `check-immutable`, search, and the export are untouched: work threads cannot reach the export or trip a record rule because they are never in a `Tree`.
3. Still one thread implementation: the same `parseThread`/`writeThread` (text format and read-back check), the same `writeMessage` (ask, reply, close, the held rule, the replay on approval), and the same `openIn`/`waitingIn`. Only the final write differs (`publishWorkThread` versus `publish`), chosen by the subject's prefix.

Storing the Markdown text rather than a JSON thread keeps parse and write single; a message's options later (s-raw3fj) become one more optional message key beside `by`, `when`, `where` (`readMessage`'s `checkKeys`, `ts/src/core/threads.ts`), and old rows stay readable since the key is optional.

## What was built (handles)

- `ts/src/core/threads.ts`: `workItemKind(id)` (local prefix table `k` task, `a` artefact, `r` session, same 32-character alphabet as `ids.ts`); `parseThread` and `writeThread` take an optional fourth/third parameter `subjects: "records" | "work items"` (default `"records"`, so record behaviour is unchanged); work subjects refuse anything else with "about must name a task, an artefact, or a session".
- `ts/src/app/ports.ts`: three `Store` methods (signatures below).
- `ts/src/app/state.ts`: `State.work` (`texts`, parsed `threads`, `titles` of the work items open threads are about), read in `readState` through `readWorkThreads` (module-local).
- `ts/src/app/work-threads.ts`: `subjectOf(store, state, ref)`, the subject resolver: work-item prefix → `store.workItem`, "no task named k-…" / "no artefact named …" / "no session named …" (NotFound); otherwise the old `resolveRef`.
- `ts/src/app/threads.ts`: `writeMessage` resolves through `subjectOf` (so held approval replays work too, `ref` stays `thread.about`), mints `q-` against record and work threads together, writes with the matching `subjects`, skips the record check for work threads (`checkResult([], [])`), and publishes through `publishWorkThread` with base = the stored text; `find`, `openIn`, `waitingIn` include work threads; titles include work-item titles.
- `ts/src/store/sqlite-store.ts`: `workItem` answers null; `workThreads`; `publishWorkThread` (optimistic on the stored text, NotFound without the project, `openHold` check and the `approved` event in the same transaction).
- `ts/src/store/events.ts:41-42,107`: `KEEP_HEAD = new Set(["project", WORK_THREAD])`, `if (!KEEP_HEAD.has(row.kind))` bumps the head; line 125 clears `work_threads` in `rebuild`.
- `ts/src/store/projects.ts` `addMember`: a name used as a role in a work-thread message cannot join, as for record threads.
- `ts/src/cli/thread-output.ts` `threadHead`: with no title, a work thread's second line is "a task", "an artefact", or "a session" instead of "about k-…, not found"; record output unchanged.
- Test doubles: `MemoryStore` (`ts/tests/app/fakes.ts`: `workItems`, `askedFor`, `workThreadTexts`, `workPublishes`), `Forwarding` (`ts/tests/store/interleaving.ts`).

Tests (all seen failing first):
- `ts/tests/core/work-threads.test.ts`: prefix kinds incl. `r-`; round trip for `k-` and `a-`; record subject refused on a work thread and the reverse.
- `ts/tests/app/work-threads.test.ts`: ask on `k-` and `a-` (no tree write); reply and close; unknown `k-`, `a-`, `r-` refused with nothing written; record ask never asks for a work item; held message plus approval; waiting and listing with titles; one `q-` ID space.
- `ts/tests/store/work-threads.test.ts`: stored apart from the tree and through a rebuild; rejected on a moved base; a work-thread write between a record read and its publish rejects nothing; approval closes the hold in the same write; missing project; `workItem` null; role scan.
- `ts/tests/app/export-work-threads.test.ts`, `ts/tests/api/work-threads.test.ts` (real git in a temp bare repo, isolated config): the export carries record threads and never work threads; a work-thread write starts no export; API `ask k-aaaaaa` is 404 "no task named k-aaaaaa".
- `ts/tests/cli/work-threads.test.ts`, `ts/tests/e2e/work-threads.test.ts`: CLI heads; `lodge ask k-aaaaaa` exits 2 with "lodge: no task named k-aaaaaa".
- `ts/tests/store/database.test.ts`: the three schema-version pins moved 3 → 4.

## Signatures later slices call

```ts
// ts/src/app/ports.ts, Store
workItem(id: string): Promise<{ id: string; title: string } | null>;
workThreads(): Promise<ReadonlyMap<string, string>>;
publishWorkThread(
  id: string,
  about: string,
  base: string | null,
  text: string,
  message: string,
  approves?: number | null,
): Promise<PublishOutcome>;
// ts/src/core/threads.ts
export function workItemKind(id: string): "task" | "artefact" | "session" | null;
export function parseThread(path: string, text: string, people?: ReadonlySet<string>, subjects?: "records" | "work items"): Thread | Problem;
export function writeThread(thread: Thread, people?: ReadonlySet<string>, subjects?: "records" | "work items"): string;
```
`Lodge` is unchanged: `ask(ref, raises, by, text, options)`, `reply(id, by, text, options)`, `close(id, by, options)`, `thread(id)`, `threads()`, `threadsWaiting()` take `k-…`/`a-…` refs as they take records; `thread(id).about` is null for a work thread.

## How the steering points landed

Spec review (`plan-review-spec.md`):
1. Not under `lodge/threads/` nor in `files`: done, own kind and table, same thread code behind the store.
2. No `heads.rev` bump: `ts/src/store/events.ts:41-42,107` (`KEEP_HEAD`); slice A's named seam should absorb `WORK_THREAD` there at the merge.
3. s-yj4r17 and s-0c65f3 still say `about` names a decision or an entry: built anyway on s-ts73yt, s-xakcm0, s-anc255, d-wc9wt2; entries not edited; wording change goes to the author.
4. `core/ids.ts` untouched; prefix recognised locally in `core/threads.ts` (`workItemKind`), `r-` carried as "session" with nothing built for it (asking about `r-` today answers "no session named …").
5. Room for options: the stored text's message keys gain an optional `options` later; nothing built.
6. File modes: all new files are 100644; nothing to fix.

Build review (`plan-review-build.md`):
1. `workItem` declared exactly as given; `SqliteStore` answers null; `MemoryStore` answers from `workItems`.
2. The four ties: `core/threads.ts` `about` check by `subjects`; `check-state.ts` untouched because work threads never enter a snapshot; `resolveRef` wrapped by `subjectOf`, which the approval replay goes through (tested); the export untouched because work threads are never in the tree (tested at app and git level).
3. Storage decided: own kind and table, reasons above.
4. Apply cases in `ts/src/store/work-thread-events.ts`, called from `store/events.ts`.

## Builder's decisions the plan did not settle (cost if wrong)

- Body stores the Markdown text, base compared by exact text. If JSON were wanted: a migration of stored bodies, small while no server holds work threads.
- Work threads skip the record check entirely (`checkResult([], [])`), so a failing record never blocks a work-thread write. If work threads should be checked (length guidance on message text?), a new check path.
- Titles are fetched in every `readState` for open work threads (one `workItem` call per distinct subject). If reads get slow with many open work threads, batch the lookup.
- A held message's `held`/`approved` events still bump `heads.rev`, so approving a held work-thread message can reject one concurrent record publish, which then retries. Rare; fix by adding those kinds to the seam if it matters.
- A record ask and a work ask racing could mint the same `q-` ID (the two writes check different places). Six random characters make it very unlikely; a cross-check in `publishWorkThread` against `lodge/threads/<id>.md` would close it.
- s-xakcm0 says a task "has its own thread", singular; nothing limits a work item to one thread. If one is meant, `ask` must refuse a second open thread.
- Migration 4 collides with slice A's migration number: at the merge, concatenate (A's and T's become 4 and 5) and move the three pins in `database.test.ts`.

## Open points for the merge

- Wire `SqliteStore.workItem` to A's task table (and later artefacts), with an e2e `lodge ask k-…` on a real task.
- Fold `WORK_THREAD` into slice A's head-bump seam (`events.ts:41-42,107`).
- Migration order with A (above).
- Specification wording: s-yj4r17, s-0c65f3 (author).

## Gate

`sh scripts/check-ts.sh` on `fe60f64`: biome clean (49 infos, no warnings), tsc clean, "no dependency violations found (376 modules, 1440 dependencies cruised)", knip clean, then "2178 pass, 1 fail, 8253 expect() calls, Ran 2179 tests across 199 files".
The one failure is `tests/api/challenge-limit.test.ts` "1001 sign-in options retain exactly the newest 1000 challenges", timed out at 5000 ms; it also fails alone on this loaded machine (5.53 s), untouched by this slice.
