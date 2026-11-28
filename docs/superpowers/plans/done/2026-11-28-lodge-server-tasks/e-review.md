# Slice E review: session questions, end to end

Model: Claude Opus 5.5 (claude-opus-5-5), one agent, no subagents.
Diff `5da779a..571265e` on `server-tasks-e`; a scratch copy (git archive of 571265e, the worktree's `ts/node_modules` symlinked, the worktree untouched).
Scratch tests: a scratch file `zz-review.test.ts` (R1 to R8), run in a scratch copy and moved out before the gate.
Bounding: bun panics under `ulimit -v 2000000` (Illegal instruction at start, JSC's address reservation), so every run used `systemd-run --user --scope -p MemoryMax=2G -p MemorySwapMax=0` inside `timeout`.

## Gate

`sh scripts/check-ts.sh` on the scratch copy of 571265e (log in the scratch copy, load average about 21): biome clean (infos only), tsc clean, depcruise no violations (444 modules), knip clean; bun test 2490 pass, 1 fail, `tests/api/challenge-limit.test.ts` "1001 sign-in options retain exactly the newest 1000 challenges" at the 5 s timeout.
Alone: 1 pass 1 fail at the default timeout, 2 pass with `--timeout 60000`, so it counts as passing.
The compile hook, the passkeys flood, and `repository_has_no_violations` passed in the full run.

## Verdict per check

1. What a session reads back: correct.
   `sessionMessages` (`ts/src/app/session-questions.ts:218-246`) reads only rows of this project's store whose `session` is the authenticated session, skips messages whose writer is that session, and held or declined replies are never in the thread text.
   R1: ask, reply by `ada` held, poll (cursor c0), unrelated ask on another task, approve, poll after c0 gives the reply once, poll after the new cursor gives nothing.
   R2: two holds, approve the second then the first; polling between gives each once, in approval order; polling from c0 gives both, once each.
   A cursor is only a lower bound over the caller's own threads, so one session's cursor reads nothing of another's (R8: `after: 2^53-1` answers `[]`).
2. Who a message is from: correct for every write path.
   `publishWork` (`ts/src/app/work-threads.ts:84`) takes the session from `w.actor`, never `by`; the row's `session` and `options` are set only on insert (`ts/src/store/work-thread-events.ts:44-52`), so a later writer never becomes the opener.
   R3: session ask, project-token reply, another session's reply, the person's own reply by cookie, and an agent's reply as `ada` approved: `writers` = `[session, null, other, null, null]`, and `rebuild` gives the identical row; the four replies are delivered, the session's own question is not.
   Reopen reasons go through `lodge.reply`/`lodge.ask` (`ts/src/app/tasks.ts:107-120`), so they are covered too.
   Old rows: see M2.
3. The waiting list: correct; the `task` key breaks no reader (`ts/src/api/page.js:182-185` reads `project`, `kind`, `question`, `about`, `by`, `at`, `options`; the CLI does not read the list).
   Options are bounded and stripped of C0, C1, line and paragraph separators, and the listed bidi characters, but other invisible format characters pass (M1).
   Builder's call 1 (a project token cannot ask even naming a live session): see M3.
4. 200ac6a: no behaviour change; the moved object literal and call are identical field for field (`id`, `about`, `base`, `text`, `messages`, `message`, `approves`), the same `thread` and `state` objects are passed.
   Lines at 571265e: `threads.ts` 273, `work-threads.ts` 90, `session-questions.ts` 95, `waiting-across.ts` 228.
5. Tests: the e2e test is the full path (session ask with options file, the person's list, a held `lodge reply --by author`, approval, `session messages`, next cursor empty) and cannot pass without the code (neither verb exists before it).
   Each Done line has a test; the store test, the API tests, and the waiting test are not vacuous (the `elsewhere` assertion in `tests/api/waiting-across.test.ts` fails if the membership filter at `waiting-across.ts:218` is removed, since `threadItems` does not filter by person).
   Gap: no test takes a cursor before an approval and polls after it (M4).

## Blocking

None.

## Important

None.

## Minor

M1. Options keep invisible format characters, so two options can look the same.
`ts/src/app/session-questions.ts:161`: `UNSHOWN` covers `\p{Cc}`, `\p{Zl}`, `\p{Zp}`, and the bidi marks, not the rest of `\p{Cf}`.
R5: `["Yes", "Ye​s", "No­", "﻿No", "Ok\u{e0041}"]` is accepted with status 200 and stored as five options, two of which show as "Yes" and two as "No"; the duplicate check passes because the strings differ.
Smallest fix: `/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu` (it already includes every listed bidi character), plus a test with U+200B and U+00AD.

M2. A row migrated by migration 8 gets wrong writers on its next write, and `rebuild` disagrees with it.
`ts/src/store/schema.ts:134` defaults `writers` to `'[]'`; `ts/src/store/work-thread-events.ts:28-35` then pads every earlier message with the new writer's session.
R4: a thread with two messages, `writers` set to `[]` as the migration leaves it, a reply by session `r-444444`: live `["r-444444","r-444444","r-444444"]`, after `rebuild` `[null,null,"r-444444"]`.
No delivery is wrong today, since before this slice no write set `session`, so no old row has an opener and `sessionMessages` never reads one.
Smallest fix: the migration also runs `update work_threads set writers = (select json_group_array(null) from json_each(cursors));`.

M3. Builder's call 1: right by the letter of call 10, too narrow by its reason.
`ts/src/app/session-questions.ts:179-184` refuses any actor without `actor.session`.
Call 10 widened only reports to "a project token naming a live session", for the reason that "a cloud session holds only its environment's project token" (s-51ab7j, from build step 4).
That reason applies equally to asking and reading answers, so with this slice a cloud session can report but can never receive an answer (s-rx3eqg).
Widening would grant no new power: a project token already reads every thread (`thread`) and writes every work thread of its project, so naming a session only attributes the opener, as reports already trust it to.
Not this slice's to decide, and not needed for build step 2's Done; recorded for the author with step 4.
Smallest fix when wanted: in `sessionOf`, for an agent with no session, take a `session` field and check it as the report path does (a live run of this project), using that run's `{ id, task }`.

M4. No test takes a cursor before an approval and polls after it.
`tests/api/session-questions.test.ts` `a_held_reply_reaches_the_session_only_once_the_person_approves_it` polls with no cursor both times, and the e2e test calls `session messages` without `--after` before and after the approval.
An implementation that numbered a held reply by its hold's sequence number would pass both.
Smallest fix: add R1 and R2 (scratch file) as API tests.

## Pre-existing (not this slice's faults)

P1. A signed-in person reaches any project (`ts/src/api/auth.ts:18-21`; `ts/src/api/operations.ts:96-97` checks only that the project exists).
R6: project `elsewhere` owned by `bea`, `ada` (the server's sign-in person, not a member) reads its session's thread (200), replies `--by coordinator` (published), and replies `--by ada` (published unheld, since `ada` is not a person of `elsewhere`); `session messages` of that project's session delivers both as answers.
How bad with E merged: the server has one sign-in person (`ts/src/api/session.ts:21` returns `person(setup.person)`), so "someone else" is only the owner acting in a project she does not belong to; E adds that those writes now reach that project's sessions as answers. Low today; high as soon as a second person can sign in.
Smallest fix: in `operate`, for a person actor, `if (!(await options.projects.members(project)).has(actor.name)) throw new ApiError("forbidden", …)` before `lodgeFor`.

P2. `approve` and `decline` compare names only (`ts/src/api/person.ts:74-97`, `ts/src/app/held.ts:12-24`).
R6: `ada` approving `bea`'s hold in `elsewhere` gets 403 "only bea approves this".
A hold's person is always a person of the project when held, and only `setup.person` signs in, so nobody but the named person can approve a held reply to a session; the gap is membership only (a member later removed, or name collisions once there are several accounts).
Smallest fix: the same membership check in `personOperation` after the project lookup (`person.ts:74-77`), which covers `confirm`, `held`, `approve`, and `decline` at once.

## Also seen

- `ts/src/api/person.ts:41-56`: `token-issue`, `token-revoke`, and `tokens` have no membership check either; the owner can mint a token for a project she is not in (pre-existing, same fix as P1).
- The waiting list's thread item shows the last message as `question` (`ts/src/app/waiting-across.ts:539`, W's design): once any agent replies to a session's question, the list shows that reply with the question's options, not the question (s-raw3fj says "the question").
- A session's own words written with the project token are echoed back (R7), since `writers` records only the session token's session; inherent in call 5.
- `sessionMessages` reads every work thread of the project and the whole record state on each poll (`session-questions.ts:219-221`); fine at this size, a filter on `session` in the store when polling grows.
- A thread about a session (`r-`) gets `task: null` (builder's call 9); the run's task is one lookup away.
- `ts/src/app/work-threads.ts:67`: the comment above `publishWork` follows the closing brace with no blank line (style only).
- `session-messages` accepts `after: null` as 0 (R8), consistent with omission.
