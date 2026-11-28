# Review of slice T (`server-tasks-t`, fe60f64 against c5632f3)

Model: Claude Opus 5.5.
Read-only; scratch tests and mutations ran in a scratch copy (scratch test file `tests/store/review-t.test.ts` there).
No remnant of 19072d1 is left: the end-state diff touches none of `export-rules.ts`, `exporting.ts`, `check-state.ts`, `snapshot.ts`, `ids.ts`, `options.ts`, `lodge.ts`, and `git grep 'work/threads'` is empty.

Counts: Blocking 0, Important 1, Minor 9.

## Important

### I1 · a work-thread text that does not parse makes every read and write of the project fail, records included, with no repair path

`ts/src/app/state.ts:33-36` parses every stored work thread inside `readState` and throws a plain `Error` on a problem; `readState` is called by every record operation too (`app/writes.ts:52,75`, `app/confirm.ts:24,62`, `app/threads.ts:126`, `readChecked` at `state.ts:88`).
A record thread with the same defect becomes a check problem the author can see and fix (`core/check-state.ts`, `load`), so this is the one place the two kinds of thread are handled differently, and the work-thread side is the worse one: nothing can rewrite or remove a work thread, so the project stays down.
Scratch test `a_bad_work_thread_text_breaks_record_reads`: one `publishWorkThread` with text `"not a thread"`, then a record `ask` fails with "work thread q-zzzzzz: the file must start with a --- line opening its header".
Today only `writeMessage` writes, with its read-back check, so the trigger is a later writer calling the port directly (the merge task's reopen reason, B, E) or a change to `people` (the parse depends on it: `core/threads.ts` `readMessage`, `people.has(by)` decides `where` and the stamp form), and `publishWorkThread` (`store/sqlite-store.ts:48-86`) accepts any text.
Smallest fix: read work threads only in the thread operations (move `readWorkThreads` out of `readState` into `app/work-threads.ts`, called by `writeMessage`, `listOpen`, `show`, `waiting`), and turn a parse problem into a listed problem (skip the thread, report it in `read`) instead of a throw.
That also stops every `lodge add` paying one `workItem` call per open work-thread subject (`state.ts:38-42`).

## Minor

### M1 · approving a held work-thread message moves `heads.rev`, against call 9

`ts/src/store/sqlite-store.ts:80-83` appends an `approved` event, which is not in `KEEP_HEAD` (`store/events.ts:42,107`); the `held` event at hold time and a `declined` event move it too.
Scratch test `approval_of_a_work_message_moves_heads_rev`: rev 3 before approval, 5 after.
Real but small: one bump per held message, at the pace of a person, absorbed by the three retries in `writeMessage` and `add`; call 16 makes this the normal path for a person's answer to a session, so it is not rare in waves 2 and 3.
Adding `held`, `approved`, and `declined` to `KEEP_HEAD` is not the fix: it changes record behaviour pinned by `tests/store/held.test.ts:26` ("a_hold_is_an_event_and_not_a_file" expects the rev to move) and fails two more (`approval_and_files_land_together`, `a_declined_hold_cannot_be_approved`), seen in scratch.
Smallest fix for the approval: `publishWorkThread` writes its approval as a kind of its own (for example `work-approved`, applied by the same `approved` case and listed in `KEEP_HEAD`), with a store test that a record publish read before the approval still publishes.
The hold and the decline of a work-thread message would need the store to tell the hold's subject; leave them unless the author wants call 9 to the letter.

### M2 · a record ask and a work ask racing can mint the same `q-` ID, and the work thread is then silently shadowed

`ts/src/app/threads.ts:133-142` mints against both maps from one read, but `publishWorkThread` checks only `work_threads` and `publish` checks only `heads.rev`, which a work-thread write does not move.
Chance per concurrent pair: 1 in 32^6, about 1e-9 (`core/ids.ts` `mintId`, random entropy).
If it happens nothing is overwritten: both rows exist, but `find` (`threads.ts:36-41`) returns the record thread first, so the work thread is listed and waits but can never be replied to or closed.
Smallest fix: in the `publishWorkThread` transaction, return REJECTED when `files` holds `lodge/threads/<id>.md` (the retry re-mints); the reverse direction needs `publish` to check `work_threads` for a new thread path, one query.

### M3 · work threads skip the append-only rules that record threads get

`threads.ts:180-183` replaces `checkChange` with `checkResult([], [])` for a work thread, so `core/check-immutable.ts:47-64` (about, raises, opened unchanged; messages only appended; a closed thread stays closed) never runs on them.
`writeMessage` keeps those rules by construction (`appended`), but the port takes any text, so the first direct caller can break them unseen.
Smallest fix: export the thread part of `check-immutable.ts` as a function of (old, new) and call it in `writeMessage` for work threads against `state.work.threads.get(id)`.

### M4 · the parse of stored work threads is written three times and will be four

`app/state.ts:33-36` throws on a problem, `store/projects.ts:99-104` drops it silently, and slice W's cross-project waiting list will need a third reader of `work_threads` across projects.
Smallest fix: one function in `core/threads.ts` (or `app/work-threads.ts`) from texts and people to threads and problems, used by all.

### M5 · the work-item prefix is recognised twice after the merge with A, and the alphabet is copied

`ts/src/core/threads.ts:26-30` (`WORK_ITEM` repeats `ids.ts`'s `ALPHABET`); `server-tasks-a` adds `isWorkItemId` in `core/work-items.ts` for the same prefixes.
Smallest fix at the merge: keep one recogniser in A's `core/work-items.ts`, with T's `workItemKind` there built on `isId`, and drop the regex copy.

### M6 · the core front-door test gains a hard-coded name

`ts/tests/core/front-door.test.ts:45-47` allows `workItemKind` by name, so any symbol of that name in any file passes `front_door_exports_nothing_else`.
A's branch allows by file (`tasks.ts`, `work-items.ts`), which keeps the check's shape.
Smallest fix: move `workItemKind` into A's `core/work-items.ts` at the merge (M5) and drop the name list.

### M7 · `show` of a work thread gives no title, though listing gives one

`ts/src/app/threads.ts:243-255` returns `about: null` for a work thread, so `lodge thread q-…` prints "a task" on its second line (`cli/thread-output.ts:7-9`) where `lodge threads` prints the task's title (`state.work.titles`, open threads only).
Smallest fix: `ThreadShown` carries the work item's title (one `workItem` call in `show`), and `threadText` uses it.

### M8 · the store port is thin for the slices that follow

`ts/src/app/ports.ts:66-79`: `workThreads()` returns only id to text, while the table already holds `about` and `seq` (`store/schema.ts`, migration 4) that nothing reads.
D (a task's open threads in its brief) and C (an artefact's thread) need the threads about one subject; E's "messages since" needs a cursor, and the plan review names the event `seq` for it (`plan-review-build.md` W2-3), but the projection holds one `seq` per thread, not per message, so the per-message cursor has to come from the `work-thread` events.
The opening session (plan-review-spec: route by the session on the thread, never by `by`) has no slot in `WorkThreadBody` (`store/work-thread-events.ts:5-9`); options are deferred by design.
Smallest fix now, since every implementer (`SqliteStore`, `MemoryStore`, `Forwarding`) changes with the port: return `{ text, about, seq }` per thread, and say in the port comment that `workItem` answers within this project only (A's comment already does).

### M9 · `app/threads.ts` is at 273 of 300 lines

The next slice that touches it (E adds options and the session) will cross the limit; the work-thread branches of `writeMessage` (`threads.ts:161-203`) are the natural piece to move into `app/work-threads.ts`.

## The questions of the dispatch, answered

1. One implementation: parse, write, ask, reply, close, the held rule, waiting, and listing are the same code; the branches on "is this a work thread" are `core/threads.ts:26-30,47-53` and the matching `writeThread` parameter (`subjects`), `app/work-threads.ts:9-12` (`subjectOf`), `app/threads.ts:38` (`find`, two maps), `:140` (mint set), `:162,165,170-183,194-203` (`work`: write mode, check skipped, publish route), `:231,236` (`openIn`), `:250` (`show`), `app/state.ts:28-48` (separate parse, I1), `store/projects.ts:89-104`, `cli/thread-output.ts:6-8`.
   The second path that will drift is the parse and its error handling (I1, M4) and the skipped rules (M3).
2. Storage: two replies racing land once each in order (scratch `two_replies_racing_both_land_once`; the role of `touchHead` is played by comparing the stored text with `base` in the same transaction, `sqlite-store.ts:66-73`; text only grows, so no ABA); `rebuild` after hold, approval, reply, person's reply, and close gives the same `work_threads`, `held`, and `heads` rows (scratch `held_approved_replied_closed_rebuilds_to_the_same_state`); ID collision: M2.
3. Held rule: an agent writing as a person is held, approval publishes as that person, decline leaves no row and no listed thread, another owner's approval is Forbidden (scratch `decline_leaves_no_trace_and_only_ada_approves`, passing); `heads.rev`: M1.
4. Isolation: work threads never enter a `Tree`, so the export, `Snapshot.threads`, `lodge check`, and the lodge 0.2 differential cannot see them; `parseThread` and `writeThread` default to `"records"` with the old message; `git diff c5632f3...server-tasks-t -- ts/tests` changes no record-thread expectation, only the three schema pins (3 to 4) and M6.
5. Port: M8.
6. Subjects: an unknown `k-`, `a-`, or `r-` is NotFound before any write (tested); another project's work thread is unreachable by `thread` and absent from `threads` (scratch `other_project_work_threads_are_unreachable`, passing), resting on `SqliteStore` filtering by project and on A's `workItem` doing the same; prefixes: M5.
7. Tests: mutations each caught for the right reason: `KEEP_HEAD` without `WORK_THREAD` fails the two store tests about the head; minting without work threads fails `record_and_work_threads_share_one_id_space`; dropping the base check fails `a_work_thread_write_is_rejected_when_its_stored_text_moved`.
   Untested in the branch: decline, approval by the wrong person, racing replies through `writeMessage`, rebuild after a held and multi-message thread, cross-project isolation, the head on approval (M1), a bad stored text (I1), the ID collision (M2); the scratch tests above cover the first five and can be lifted as they are.
8. Fit: no change to `tests/structure/`, `.dependency-cruiser.cjs`, or `knip.json`; every module under 300 lines (M9); `core` and `app` pure; comments state facts; user-facing text British, Oxford comma ("about must name a task, an artefact, or a session"), no em-dashes.
