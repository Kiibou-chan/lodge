Counts: Blocker 0, Important 1, Minor 5.

# Step 4, slice S review: start items in the waiting list

Reviewer: Claude Opus 5.5, one pass, no subagents.
Branch `server-runner-s` at f26f13d against base 86227aa.
Probes ran in a detached scratch worktree (`.claude/worktrees/review-s4s`, removed after); nothing on the branch was touched.

## Findings

### I1 (Important) · Reassigning the task hides a start item from her and blocks her answer

Handles: `ts/src/app/waiting-starts.ts:56` (the list filters on the task's current assignee), `ts/src/app/start-items.ts:61-63` (`answerStart` authorises on the current assignee), `ts/src/core/tasks.ts:124-125` (an agent may change `assigned`; only `reopened` needs a person).
Input, run as a probe through `tests/api/world.ts`: a task `k-sab000` assigned to `ada`; `startItems.flag("work", "k-sab000", "claude-code", "r-sess00", "k-sab000", "r-sess01")`; then the project token sends `task-assign {project: "work", id: "k-sab000", assignee: null}`.
What happens: `task-assign` answers 200; `waiting-across` for `ada` goes from `["started"]` to `[]`; the item is still open in the store; `start-confirm` on it answers 403 "only the assignee of k-sab000 answers this start".
A session token can do the same to its own task and to the children it created (`ts/src/app/tasks.ts:46-56`, `ownTask`), and reassigning to another member name hides it just as well.
So a prompt-injected session that starts a same-kind child (call 9: acts at once and is shown to her as started) can make the flag vanish from her list, and any project-token holder (every cloud session of the environment, section 5) can hide every flagged or held start of the project.
The open item also stays stuck: nobody can dismiss it, and under H1 it keeps counting towards its root's ten (call 8, `recheck2` m-d).
Her stop path is not lost (O's `sessions` lists live placements), which is why this is Important and not a Blocker; the flag itself is the control call 9 describes.
Fix: record the person on the item when it is written, as `held` records `person` and `authorised` checks the stored one (`ts/src/app/held.ts:21-23`): `wait` and `flag` read the task's assignee inside their transaction, refuse a task with no assignee (which also makes "shown to nobody" impossible by construction instead of relying on H1, call 10), store it in a `person` column, and `withStarts` and `answerStart` filter and authorise on that column, not on the live task.
This adds a field to the plan's verbatim `StartItem`, so it is for the author (below).
Test: the probe above as an api test, expecting the item still listed for `ada` and `start-confirm` answering 200 after the reassignment.

### M1 (Minor) · The store checks the IDs but not the agent kind or reason, and persists whatever object it is handed

Handles: `ts/src/store/start-items.ts:35-56` (`opened` checks starter, root, session; writes `json(opened)`), `:60` (`wait` spreads the caller's object), `ts/src/app/waiting-starts.ts:33` and `:41` (`item.agent` goes raw into `question`).
Input, run as a probe: `startItems.wait("work", { task, agent: "claude-code\nINJECTED", starter: "r-sess00", root: "k-sab000", reason: null, token: "lodgea_secret" })`.
What happens: written without complaint; the event body is `{"task":…,"agent":"claude-code\nINJECTED",…,"reason":null,"token":"lodgea_secret","session":null}`, and the question reads `r-sess00 asks to start a claude-code\nINJECTED session on k-sab000; it is held for you`.
Today the callers are H1 and O with a typed `AgentKind` from P's strict parse, so this needs a caller bug to bite; but the brief asks that every text an item shows be cleaned or fixed, the builder's own call says the store checks what it is given, and a spread of a larger object (a launch request, a verdict) into `wait` would put its fields, a token among them, into the event log for good.
Fix: in `opened`, refuse an agent outside `MODES`' keys (`ts/src/core/runner-modes.ts:3`, `Object.hasOwn(MODES, agent)`) and, for `run-start-waiting`, a reason outside `no-runner` and `held`; write an explicit body `{ task, agent, starter, root, session, reason }`.
Test: extend `wait_and_flag_refuse_a_starter_root_or_session_that_is_not_an_id` with an unknown agent, a null reason on `wait`, and an extra field absent from the stored body.

### M2 (Minor) · Actor `lodge` here, `server` in slice G and in step 2's accounts; the person's answer is not attributed

Handles: `ts/src/store/start-item-events.ts:11` (`ACTOR = "lodge"`); slice G `ts/src/store/placements.ts:55` and `ts/src/store/starts-settings.ts:23` (`"server"`); base `ts/src/store/accounts.ts:28`, `:47`, `:98` (`"server"`).
The plan names no actor for these events (calls 8, 9, section 7), so the precedent decides: `server` for what the server writes on its own.
Both texts are valid person names (`ts/src/api/setup.ts:85`, `^[a-z][a-z0-9-]{0,31}$`), so neither is unambiguous; that is step 2's, but a third spelling makes it worse.
The person's `dismissed` and `confirmed` (and H1's `launched`) are written as `lodge` too, unlike runs and tasks, which record `actorText(actor)` (`ts/src/store/runs.ts:59`, `ts/src/store/tasks.ts:75`).
With one signed-in person the answerer is recoverable from `how`, so nothing is lost today.
Fix: `ACTOR = "server"`; give `close` an optional `actor: Actor` and write `actorText(actor)` when it is given (the builder's own "cost if wrong").
Which spelling wins is the merge's to settle with G; both slices should not land as they are.

### M3 (Minor) · The membership check in the operations is untested

Handle: `ts/src/api/start-items.ts:22` (`settingsFor`).
Mutation run in the scratch worktree: the condition replaced by `if (false)`; all 11 tests of `tests/api/start-items.test.ts` still pass.
The `nosuch` case answers 404 either way, since `answerStart` then finds no open item.
What the check guards: for a project the person is not a member of, without it the answer distinguishes 404 (no such item) from 403 naming a task ID of that project.
Fix: a test with a second project whose members exclude `ada` and an open item in it, expecting 403 "ada is not a member of project …" and no new event.

### M4 (Minor) · The fake is not held to the SQLite store's contract

Handle: `ts/tests/app/start-fakes.ts:6-50` against `ts/src/store/start-items.ts:35-56`.
The fake accepts a starter `ada`, a session that is a `k-` ID, an unknown project or task, and numbers items per instance from 1; the store refuses the first four and numbers by global event sequence.
An app test written against the fake can therefore pass with inputs the real port refuses (the app tests use only valid IDs today, so nothing is wrong yet).
Section 6 and the test-time rules call a contract run on both the fake and SQLite right for a port.
Fix: one contract helper (open, close once, project isolation, byStarter open only, refusals) run against both; or make the fake refuse what the store refuses.

### M5 (Minor) · Cases repeated across layers

Handles: wrong-kind refusal at `ts/tests/app/start-items.test.ts:154` and again at `ts/tests/api/start-items.test.ts` (`%s_refuses_the_other_kind_of_item`); close-once at the store (`close_closes_an_open_item_once…`), the app (`answer_start_dismisses…once`), and the api (`%s_closes_its_item_once…`).
Cost is small (the api file is 411 ms alone, each case a fresh `world()` of about 35 ms), but the brief asks for each case at the lowest layer that shows it.
Fix: drop the api wrong-kind pair; keep the api close-once, which the plan lists.

## The builder's calls

1. Start-item kinds in `WORK_ITEM_EVENTS` as one spread entry, their own apply module, a closing apply that throws like `settleHold`: sound.
   It is not a second hold mechanism: the plan's slice S names `start_items` and `applyStartItemEvent` as their own projection, and the jobs differ (`held` replays a deferred write on approve; a start item is answered by a launch, a dismissal, or a confirmation).
   `rebuild` restores them: verified, `rebuild_restores_the_start_items` would fail without the `deleteFrom("start_items")` line (primary-key clash on replay).
   No kind moves `heads.rev`: verified by `start_item_events_move_no_head…` and by `applyEvent` returning before the head update for every map entry (`ts/src/store/events.ts:96-97`).
   A replayed close (a second `run-start-closed` for one item) throws, so `rebuild` refuses that history, and none can be written, since the apply runs inside the append's transaction and Kysely's SQLite driver serialises transactions.
   No closed item can be revived: the only insert is keyed by the event's own sequence.
2. `StartItems` as a server-wide port on `ApiOptions`: sound.
   Every query filters on the project (`ts/src/store/start-items.ts:76-80`, `:93-96`), the operations check membership first, and `answerStart` reads the item and the task in the same named project; `start_items_belong_to_their_project` shows an item of one project neither listed nor closed through another.
   No cross-project path found; the only gap is M3's missing test.
3. Collector in `app/waiting-starts.ts`: sound, keeps `waiting-across.ts` under 300 lines.
4. `TasksOf` structural type to break the cycle: sound.
5. Actor `lodge`: not sound as it stands; see M2.
6. `byStarter` answers open items only: sound for both named readers.
7. `close` answers false for a non-open or malformed ID and writes nothing: sound, tested.
8. Answers person only, assignee only, right kind only, once: sound as written, but "assignee" must be the stored one; see I1.
   A session, a project token, or the starter cannot answer (person-only check at `ts/src/api/person.ts:41-42`, tested with a project token at the api and an agent actor at the app layer).
9. The store checks starter, root, and session IDs: sound but incomplete; see M1.
10. Waiting-item shape and wording: sound; title and step go through `oneLine`, the one cleaner (`ts/src/core/text.ts:52`), tested with U+202E, U+200B, U+200D, and U+FE0F.
    The agent kind is the one shown text that is neither cleaned nor checked (M1).
11. `WaitingKind` values `start` and `started`: the plan's names; sound.
12. `bun install --frozen-lockfile` in the worktree: harmless, nothing committed.

## For the author

- I1 changes the plan's verbatim `StartItem`: should a start item belong to the person who was the assignee when it was written (as a held draft belongs to its holder), or should an agent token lose the right to reassign a task (step 2's rule, `ts/src/core/tasks.ts:124`)?
  The first is local to S and mirrors `held`; the second is wider and touches step 2.
- M2: the actor text for server-written events (`server` as in accounts and slice G, or `lodge`), and whether a person's answer to a start is recorded under her name.

## Also seen

- `ts/src/api/start-items.ts:25`: both operations answer `null`; the page has nothing to read back (the builder noted this).
- The page draws `project: kind: question`, an About line with the title, and Asked by (`ts/src/api/page.js:185-188`); the task's step, which the plan says a start item shows, is in the JSON but never drawn, and the question names the task by ID only. O's page work should draw it.
- `WaitingKind` `start` and `started` print as "work: start: …" and "work: started: …" beside "held draft" and "decision to confirm"; terse but the plan's.
- Held and thread items in `waiting-across` carry agent text uncleaned (`question` of a thread is the raw first message, `ts/src/app/waiting-across.ts:183`; held titles at `:136-139`), and the page's `textContent` does not strip bidirectional controls; start items are now the only cleaned kind. Step 2's, outside S.
- `StartWaitReason` is off the `#app` front door (knip); H1's `LaunchAnswer` names it verbatim, so H1 must put it back.
- The store does not check that `root` is an existing task, only that it is a `k-` ID (`ts/src/store/start-items.ts:39`); H1 supplies it.
- For starter `person`, `by` shows the viewing person's name (`ts/src/app/waiting-starts.ts:11`); correct while one person signs in per server, wrong if a second ever can launch on another's task.
- The closing apply (`ts/src/store/start-item-events.ts:21-31`) repeats `settleHold`'s shape (`ts/src/store/events.ts:79-92`) on another table; eight lines each, the plan asks for a separate projection, not ranked.
- `close`'s pattern allows 16 digits, beyond 2^53, so `Number(id)` can round; harmless, it only fails to match.
- The tie-break test adds `START` keys only (`ts/tests/app/waiting-across.test.ts:228-229`); `STARTED` shares the case today, untested if it ever splits.
- `start_items`' primary key `(project, id)` repeats a globally unique sequence; harmless.
- H1 will also need "only the item's person may launch it" for `acceptStart`; it should call the same check as `answerStart` rather than write a second one.
- Test time: store file 215 ms, app file 92 ms, api file 411 ms, `waiting-across.test.ts` 185 ms alone; no real waiting, no process, no compile.

Counts: Blocking 0, Important 1, Minor 5
