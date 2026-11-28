# Slice E, session questions end to end: report

Model: Claude Opus 5.5 (claude-opus-5-5), one agent, no subagents.
Worktree `server-tasks-e`, branch `server-tasks-e`, base 5da779a.

## Progress

1. 200ac6a, the move (no behaviour change): the work-thread write of `writeMessage` is `publishWork(w, state, thread, content, message, approves)` in `ts/src/app/work-threads.ts`; `ts/src/app/threads.ts` 276 to 272 lines. Seen by: tests/app, tests/store work-thread files, tests/api/work-threads and session-scope, 348 pass. Pushed before the full gate (my slip); the gate on the next commit covers it.
2. 8534adf: writers per message, session questions, the waiting list, and the CLI, described below; pushed after the gate.
3. 571265e: biome had spread the new import and parameter lines so `threads.ts` reached 279; it now imports `./work-threads.ts` as `works`, 273 lines (below the 276 it started at). Gate run again (`e-gate4.log`) before the push.

Fix round on `e-review.md` (Claude Opus 5.5, one agent):

4. 23dc3ab (M1, M2, M4): options pass through one function, `shown` in `ts/src/app/session-questions.ts`, which strips `\p{Cc}`, `\p{Cf}`, `\p{Zl}`, `\p{Zp}`, and `\p{Variation_Selector}` (U+FE00 to U+FE0F, U+E0100 to U+E01EF, and the Mongolian ones), so the merge can swap it for slice D's cleaner in `ts/src/core/text.ts`; the review's ranges as a class failed biome's `noMisleadingCharacterClass`, the Unicode property does not.
   Migration 8 also runs `update work_threads set writers = (select json_group_array(null) from json_each(cursors))`, so every message written before it has a null writer, live and after `rebuild`.
5. 5bc49fe (point 2): a work-item thread's waiting item shows its first message (the question) with the options, not the latest reply; record threads still show their latest message, as before.
6. 83d8721 (point 3, pre-existing P1 and P2, own commit): one membership check, `settingsFor` in `ts/src/api/membership.ts`, details under "Membership".

## What was built

- Migration 8 (`ts/src/store/schema.ts`): `alter table work_threads add column writers text not null default '[]'`; pins in `ts/tests/store/database.test.ts:47,57,207` moved to 8.
  `WorkThreadRow.writers: readonly (string | null)[]` (`ts/src/app/ports.ts`): per message, the session that wrote it; kept by `applyWorkThreadEvent` (`ts/src/store/work-thread-events.ts`) the way `cursors` is.
  `WorkThreadWrite.session` now means the session writing the new messages; the row's `session` and `options` stay those of the opening write, as before.
- `publishWork(…, options)` passes `session: actor.session?.id ?? null` (the authenticated session, never `by`) and the options; `WriteMessageOptions.options` in `threads.ts` (net 273 lines).
- `ts/src/app/session-questions.ts` (new): `askAsSession(w, by, text, options): Promise<Written>`, `sessionMessages(w, after): Promise<SessionMessages>`; `SessionMessages { messages: { thread, about, seq, by, when, where, text, state }[]; cursor }`. `Lodge.sessionAsk(by, text, options)`, `Lodge.sessionMessages(after)`.
- `WorkItem.step: string | null` (a task's step, null for artefacts and sessions), set in `SqliteStore.workItem`.
- `ts/src/app/waiting-across.ts`: `waitingOf` reads `withWork`, so work-item threads where an agent spoke last are listed; every item gains `task: { id, title, step } | null` (the task, or an artefact's task), thread items gain `session: string | null`, and thread items and held replies to a work thread carry the thread's `options`. `NO_WORK` is now unused there.
- API (`ts/src/api/sessions.ts`): `session-ask { by, text, options? }`, `session-messages { after? }`; `sessionOperation` takes the lodge (`operations.ts`).
- CLI: `lodge session ask --by BY [--options FILE] FILE` prints `asked q-… on k-…`; `lodge session messages [--after CURSOR]` prints each message as `q-… on k-… · open · #seq · by at when[, where]`, the text indented, then `next: lodge session messages --after N` (or `no new messages`). `TOP_HELP` session line ends `ask, messages` (by hand).

## Calls (mine, each with its cost if wrong)

1. Only a session's own token asks or reads messages; a project token, even naming a live session, and the person get 403 "only a session's token asks and reads messages as the session". Cost: a cloud session holding only a project token cannot ask; widening means accepting a `session` field checked live, as reports do.
2. `session ask` refuses a `by` that is a person ("a session asks in its own role, not as ada"), so a session question is never held and its options never lost in a hold. Cost: one check removed.
3. Options: at most 10, each at most 200 characters after stripping control, format, line and paragraph separator, and variation selector characters, then trimmed; empty or repeated options refused (so `Yes` and `Ye` U+200B `s` are the same option); none means null. Cost: two constants.
4. The opener of a thread is the session that wrote its first message, through any ask (plain `lodge ask` by a session token too), so `session messages` covers every thread the session opened, not only `session ask` ones. Cost: a flag on the opening write.
5. "Own messages not echoed" is by writer session, not by `by`: a reply by another session, a project token, or the person is delivered whatever its role. The cursor answered is the newest event of the session's threads read, own messages included, so it always moves forward.
6. Each message's `state` is the thread's state now (a closed thread's earlier messages say closed). Cost: a per-message flag.
7. Writers live in a new column (migration 8), not in the event bodies read back at query time. Cost: slices D or F adding a migration renumber at merge.
8. `task` on every waiting item (null for records), not only on work items, so the shape is one; three pinned items in `tests/app/waiting-across.test.ts` gained `task: null` (and `session: null`). Cost: the page or other consumers see a new key.
9. A session's own run (`r-`) subject gets `task: null`, since its `WorkItem` has no parent. Cost: one lookup through `runs`.

## Tests (each new one seen failing first, except where said)

- `ts/tests/store/work-threads.test.ts` `each_message_of_a_work_thread_names_the_session_that_wrote_it` (with rebuild); `work_threads_answer_about_seq_cursors_and_the_opening_slots` gains `writers`.
- `ts/tests/store/task-seams.test.ts` `work_item_answers_a_task_of_this_project_and_null_otherwise` expects `step: "sketch"`: written after the code, so seen failing by setting the store's step to null.
- Fix round, each seen failing first except where said:
  - `ts/tests/api/session-questions.test.ts` `an_option_loses_every_control_format_and_variation_character` (U+200B, U+00AD, U+FEFF, a tag character, U+FE0F, U+E0100, and a duplicate through U+200B).
  - `a_cursor_taken_before_an_approval_delivers_the_approved_reply_once` and `two_held_replies_approved_out_of_order_are_each_delivered_once` (the review's R1 and R2): passed first time, since the code was already right; they pin it.
  - `ts/tests/store/database.test.ts` `migration_8_names_no_session_for_the_messages_written_before_it` (R4 as a migration: drops `writers`, sets schema 7, reopens, replies as `r-444444`): live `[null, null, "r-444444"]` and `rebuild` identical.
  - `ts/tests/api/waiting-across.test.ts` `waiting_across_keeps_a_session_question_and_its_options_once_an_agent_replies`.
  - `ts/tests/api/membership.test.ts` (R6 lifted): `a_person_reaches_no_project_she_is_not_a_member_of`; `a_person_still_issues_a_token_to_create_a_new_project` (passed first time).
  - `ts/tests/api/page-waiting.test.ts` `page_draws_the_rest_when_the_waiting_list_fails` broke the waiting list by making `projects.members` throw, which now also refuses the held list; it now makes the lodge's `waitingFor` throw.
- `ts/tests/api/session-questions.test.ts` (7): asks as itself with options on its task; only a session's token asks and reads (project token and person refused 403); options bounded and cleaned; never asks as a person, nothing held; messages after the cursor, own messages, another session's threads, and a project-token thread left out, a close delivered with state closed; a held reply delivered only once approved and a declined one never; bad cursors refused.
- `ts/tests/api/waiting-across.test.ts` `waiting_across_lists_work_item_threads_and_session_questions_of_the_persons_projects`: a session question with task title, step, options, and session; a plain `ask k-` thread with `session: null`; a held reply to the question with the task and options; nothing from a project the person is not in (owned by bea) although it holds a session question.
- `ts/tests/e2e/session-questions.test.ts`: `a_sessions_question_goes_through_the_list_and_a_held_answer_back_to_it` (session ask with an options file, the person's list, `lodge reply --by author` held, approved by the person, `session messages` prints it, the next cursor answers nothing new); `session_ask_and_messages_refuse_a_project_token_and_a_bad_cursor` (written after the code, passed first time).
- Pinned lists: `tests/cli/grammar.test.ts` and `tests/e2e/help-lists-every-command.test.ts` list commands, not verbs, so they did not change; `TOP_HELP`'s session line changed by hand. `tests/app/front-door.test.ts` gains `SessionMessages`.

## Gate

`sh scripts/check-ts.sh` on the tree of 8534adf (log kept outside the repository, load average about 20): biome clean (153 infos), tsc clean, depcruise no violations (444 modules), knip clean; bun test 2490 pass, 1 fail: `tests/api/challenge-limit.test.ts` (5006 ms timeout). Rerun alone: at the default timeout 1 pass 1 fail again; with `--timeout 60000`, 2 pass.
The earlier runs (`e-gate1.log`: knip found `NO_WORK` unused, removed; `e-gate2.log`: the app front-door test wanted `SessionMessages` listed) are fixed in the same commit.
In that run `tests/e2e/binary.test.ts`, `tests/api/passkeys.test.ts`, and `tests/structure` passed.
Final run on 571265e (`e-gate4.log`, load average about 20): biome, tsc, depcruise (444 modules), knip clean; bun test 2487 pass, 3 fail, all timeouts, each rerun alone:
- `tests/api/challenge-limit.test.ts`: with `--timeout 60000`, 2 pass.
- `tests/e2e/binary.test.ts` compile hook: with `--timeout 120000`, 2 pass.
- `tests/structure` `repository_has_no_violations`: alone at the default timeout it timed out again (7978 ms); with `--timeout 60000`, 1 pass.
Fix round, `e-gate6.log` on the tree of 83d8721: biome, tsc, depcruise, knip clean; bun test 2494 pass, 3 fail, all timeouts, each passing alone: `challenge-limit` and the `passkeys` flood with `--timeout 60000` (27 pass), the `binary.test.ts` compile hook with `--timeout 120000` (2 pass). `e-gate5.log` (23dc3ab and 5bc49fe): 2495 pass, 1 fail, `challenge-limit`, passing alone.
One `ts/.*.bun-build` stray from the killed compile deleted after each gate, none committed; no `100755` in any commit.
`ts/node_modules` was missing in this worktree: `bun install --frozen-lockfile` (from bun's cache). One `npx biome` call before that fetched biome through npm; nothing from it is in the tree.

## Membership

Membership was already recorded: the `members` table, read by `Projects.members(project)` (`ts/src/store/projects.ts:62`), which `waitingAcross` already used. No model was added.
`settingsFor(options, project, actor)` in `ts/src/api/membership.ts` reads the settings and, for a person actor, throws 403 forbidden "ada is not a member of project elsewhere" when the project exists and she is not in `members`.
- `operate` (`ts/src/api/operations.ts`) calls it before `lodgeFor`, so every record, thread, task, session, and artefact operation of a person is checked.
- `personOperation` (`ts/src/api/person.ts`) calls it after the project lookup, covering `confirm`, `held`, `approve`, and `decline`, and before `token-issue`.
- `import` and `export-target` (`ts/src/api/moving.ts`) call it in their project lookup.
- `token-issue` for a project that does not exist yet is still allowed: `project-create` needs a token issued for the new project (`tests/api/project-create.test.ts`, `tests/api/bearer.test.ts`), and a nonexistent project has no members to check.
- Agent tokens are unchanged: `authenticate` already ties them to their own project.
- Not checked, left as they are: `projects` lists every project name, `tokens` lists every token of every project, and `token-revoke` revokes any token by id; none reads or writes a project's records, but all three span projects (see "For the author").

## Also seen
- `sessionMessages` and `askAsSession` each read the whole record state (`readState`) only for the people set; `waitingOf` now calls `store.workItem` per item (title, task, an artefact's task), one transaction each.
- A held message of an agent writing as a person in a session's thread carries no session, so on approval its writer is null: right for delivery (the person's words), but the event does not say which session the agent was (B review M3 again).
- `lodge ask` by a session token about its own task also makes the session the opener, so `session messages` delivers its replies too (call 4); options exist only through `session ask`.
- The page (`ts/src/api/page.js:182-185`) shows `about` and `options` but not the new `task` step or `session`; the interface is build step 3.
- `ts/src/cli/guide.md` mentions neither `session ask` nor `session messages` (nor sessions at all, as merge 2 noted).
- `ts/src/app/threads.ts` is 273 of 300 lines after this slice.
- `tests/structure/repository.test.ts` `repository_has_no_violations` at 7.5 to 8 s now times out at bun's 5 s default even run alone under load 20; it passes alone with `--timeout 60000`.

## For the author

- M3, call 1, left as built: a project token cannot ask or read messages, even naming a live session.
  The reviewer's reasoning: call 10 widened only reports to "a project token naming a live session", because a cloud session holds only its environment's project token (s-51ab7j); that reason applies to asking and reading answers equally, so as built a cloud session can report but never receive an answer (s-rx3eqg).
  Widening grants no new power, since a project token already reads every thread and writes every work thread of its project; naming a session only attributes the opener, as reports already trust it to.
  Smallest fix when wanted: in `sessionOf`, for an agent with no session, take a `session` field and check it as the report path does (a live run of this project), using that run's `{ id, task }`.
- Whether `projects`, `tokens`, and `token-revoke` should also be limited to the person's projects (the membership check leaves them as they were).
- Whether record threads in the waiting list should also show their opening question rather than their latest message (point 2 changed work-item threads only).
- Calls 2 to 9 above, above all call 7 (migration 8, which D or F may also claim; it now also carries the `writers` backfill).
