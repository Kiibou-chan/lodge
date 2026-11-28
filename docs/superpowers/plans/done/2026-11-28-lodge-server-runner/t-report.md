# Step 4, slice T: the relay and the reply form

Model: Claude Opus 5.5 (builder, cross-cutting) for every step, no subagents.
Worktree `server-runner-t`, branch `server-runner-t`, base `server-runner` at ac962b1.

## Status

Done.
Head cf6f38c, pushed.
Commits: 128231d (relay core), bd7a15e and 5265a24 (Biome format), the hub's welcome report, 9ed0434 (page reply and wiring), and cf6f38c (gate fixes).

## Built (files)

- `ts/src/app/state.ts`, `ts/src/app/threads.ts`, and `ts/src/app/lodge.ts`: an optional `published(thread)` in the wiring, called once after a write publishes in a work-item thread, and `Lodge.notifying(listener)`.
- `ts/src/app/relay.ts` (new): `relaying(deps)` with `afterPublish`, `resend`, `restart`, and `declined`, with one chain per placement.
- `ts/src/app/runner-hub.ts` and `ts/src/api/runner-hub.ts`: an optional `HubEvents.welcomed(machine)`, called once `welcomed` is set, so a say from it goes through.
- `ts/src/api/runners.ts`: `runnersFor` became `withRunners(options, ports): ApiOptions`, which returns the options with the runners and with lodges that notify the relay.
  It also wraps `launch` and `acceptStart` so that a started answer restarts the chain, and wires `declined` and `welcomed` to the relay.
  `machinePerson(options, machine)` is the one owner lookup, used by the relay and by `page-reply`.
- `ts/src/api/page-reply.ts` (new), `ts/src/api/runner-operations.ts` (the field list, the case, and `thread` in the sessions list), `ts/src/api/page.js` (`api.reply`), and `ts/src/api/page-sessions.js` (a form with a "Reply" field and a "Send" button under each live session).
- `ts/src/main.ts`, `ts/src/api/index.ts`, `ts/tests/api/world.ts`, and `ts/tests/e2e/server.ts`: call `withRunners`.
- Tests: `ts/tests/app/thread-published.test.ts` (4), `ts/tests/app/relay.test.ts` (18) with `ts/tests/app/relay-fakes.ts`, `ts/tests/api/page-reply.test.ts` (7), one new hub test in `ts/tests/api/runner-hub.test.ts`, and updated expectations in `runner-hub.test.ts`, `runner-hub-frames.test.ts`, `runner-operations.test.ts`, `page.test.ts`, and `front-door.test.ts`.

## Tests, failing first

- `thread-published.test.ts`, all four: `TypeError: ...notifying is not a function`.
  Three failed; the no-listener case passed, being the baseline it guards.
- `relay.test.ts`, the first 17: `SyntaxError: Export named 'relaying' not found in module .../src/app/index.ts`.
- `a_message_in_the_owner_s_name_whose_writer_is_a_session_is_not_sent` was added after the writers check survived a mutation.
  With that check removed, it fails with `expect(received).toEqual(expected)`.
- `once_welcomed_the_hub_reports_the_machine_and_a_say_from_that_report_is_sent`: `- Expected - 1 / + Received + 0`, since there was no `welcomed` call.
- `page-reply.test.ts`:
  - The Done test failed first with `TypeError: undefined is not an object (evaluating 'field.value = ...')`, since there was no form.
  - The token and cross-origin test failed with `Expected: 403 / Received: 404`.
  - The cloud and welcome test failed with `no result: {"kind":"not-found","message":"no operation named page-reply"}`.
  - The refusal tests failed with the same missing operation.
  - The restart test and the clean-and-decline test were written after the operation existed.
    Each was checked by mutation: without the restart wrapper, without the `declined` wiring, and without the cleaner, it fails.
- Mutation checks, each failing at least one test:
  - In `relay.ts`: the owner check (3 fail), the writers check (1), the reset on restart (1), the reset on decline (1), the person filter in resend (1), and the cleaner (1).
  - In `runners.ts`: `welcomed` (1), restart (1), `notifying` (3), and `declined` (1).
  - In `page-reply.ts`: the owner check (1) and the cleaner (1).

## Calls made

- The owner of a session is the person of the registered machine it was placed on (`machinePerson`, from `accounts.machines()`), not the plan's `owner(project, task)`.
  It is fixed at placement, so reassigning the task cannot route a message to another person's session.
  Cost if wrong: after a reassignment, the new assignee cannot steer the running session until it is relaunched.
- One predicate serves the live path and the resend: a message is sent when its `by` is the owner and no session wrote it, read from the stored row.
  `afterPublish` therefore takes `(project, thread)`, with no actor or message, and the relay's deps are one object, not the plan's five positional arguments.
  Cost if wrong: none for safety; the signatures differ from the plan's text.
- The publish hook is an optional `published` in the lodge's wiring, set through `Lodge.notifying`, so every write through the API's `lodgeFor` (page, agent, approval, or dispatch) reaches the relay.
  The plan's additions to `tests/app/threads.test.ts` are in `tests/app/thread-published.test.ts` instead.
  Cost if wrong: a writer that builds its own lodge outside `lodgeFor` relays nothing; none exists today.
- Every publish in a session's thread runs the chain, the session's own reply included, and a declined say is sent again at that point.
  `declined` only resets the chain to `relayed`, since an immediate resend into a full queue would be declined again.
  Cost if wrong: a declined message waits for the next reply, publish, start, or welcome.
- After the runner answers a start with `started`, the chain resends from `relayed`, since the daemon drops a say that arrives between placement and `started`.
  Cost if wrong: a duplicate say, which the daemon answers with "again".
- The resend runs on a new optional `HubEvents.welcomed(machine)`, not inside `welcome`, since the hub refuses a say before `welcomed` is set.
  Cost if wrong: one more hub event; `runner-hub.ts` stays at 299 lines.
- Relayed text and `page-reply` text pass `suppliedLines` (the one cleaner).
  `page-reply` refuses a blank reply or one over 256 KiB.
  The relay replaces a stored message over 256 KiB with one sentence from lodge naming its size, so an oversize frame cannot stall the chain.
  Cost if wrong: the session gets lodge's sentence for an oversize message written by another path.
- `page-reply {project, thread, text}` is a runner operation (person-only through `personOperation`, cookie and Origin checked), so `person.ts` needed no line of its own.
  It answers `not-found` with "<thread> is not the thread of a live session of yours" for an unknown thread, an ended session, or a session on another person's machine.
  Cost if wrong: one error for three cases, which also tells nobody whose session a thread is.
- The page shows no thread text, so the reply form sits under each live session in the sessions list, and the sessions list now carries `thread`.
  The form is built in `page-sessions.js` with the page's existing `element` and `action` helpers; `page.html` is unchanged.
  Cost if wrong: the form moves when a thread view exists.
- A cloud session's say goes through its starting machine when that is online with `cloud`, else through any online machine of the owner's with `cloud`; with none, it waits for a welcome.
  Cost if wrong: a follow-up goes through another of the owner's machines, carrying the cloud ID either way.

## Gate

`flock heavy.lock sh scripts/check-ts.sh` at cf6f38c's tree: exit 0.
3591 pass, 0 fail across 314 files, with `bun test` wall time 35.62 s.
The earlier runs failed on knip (unused `Relay` type export), the front-door list, the page's operation list, and `relay.test.ts` at 315 lines; all four are fixed in cf6f38c.
My slowest test files alone: `tests/api/page-reply.test.ts` 654 ms, `tests/app/relay.test.ts` 570 ms, and `tests/app/thread-published.test.ts` 131 ms.

## Not done

- No look at the reply form in a real browser; it is tested through the page DOM fake only.
- The plan's "a held message is not sent" and "a second runner connecting resends a waiting cloud follow-up" are covered (`relay.test.ts` and the page-reply cloud test).
  There is no e2e test in `tests/e2e/`; the API test runs the whole path through `world.ts`.

## Also seen

- `ts/src/app/relay.ts` `ownersMessages` reads all work threads of the project and the current tree on every pass, the same cost as the existing session message reads.
  A thread lookup by ID in the store would make it one row.
- `ts/src/api/runner-hub.ts` is at 299 lines; the next addition there needs a split.
- `ts/src/api/runner-hub.ts:222-227`: a throw from `welcome` or `welcomed` while handling a hello ends the link.
  The relay never throws (it logs `relaying to <session> failed`), but any future `welcomed` listener inherits that behaviour.
- `bun test` wall time is 35.6 s against the brief's 23 s at 86227aa; the test count also grew from 2811 to 3591 since then, mostly from other slices.
- Biome reports 237 infos (`useLiteralKeys` in `src/api/args.ts:34`, `operations.ts:59`, and others) that predate this slice.

## Fix round

Model: Opus 5.5 throughout.
Commits: fe81153 (I1, I2), ceb84da (m1 to m4), pushed to `server-runner-t`.
Gate under the lock: exit 0, 3595 pass, 0 fail, wall time 45 s (log kept outside the repository).

- I1, fixed: `ownersMessages` returns nothing unless the owner is in the project's people, and `pageReply` refuses a person whose membership is not `owner`.
  Failing first: relay `a_message_to_a_session_of_another_person_is_not_sent` with `expect(received).toEqual(expected)` once `by "bea"` was written through a coordinator token and through ada; page-reply `page_reply_refuses_a_member_who_is_not_one_of_the_project_s_people` with `"kind": "usage", "message": "where and when are for messages by a person"` instead of not-found.
- I2, fixed: the hub no longer awaits `welcomed` in the frame queue; it runs beside it and a failure is logged as `runner <id>: resending after the welcome failed`, the link staying open.
  Failing first: both new hub tests (`a_resend_longer_than_the_frame_queue_keeps_the_link_and_its_answers_are_handled`, `a_failing_welcomed_listener_is_logged_and_leaves_the_link_open`) with `expect(received).toHaveLength(expected)`, online length 0.
  `runner-hub.ts` is 299 lines.
- m1, fixed.
  Call: every `reply` frame of a session, blank or not, triggers its relay chain through `relay.answered`, since a reply frame marks the end of the runner's turn; `declined` itself still never triggers, so a say declined again waits for the next turn and there is no loop.
  Triggering on `relayed` was rejected because it would add a whole-project pass per delivered say (the m5 cost).
  Failing first: page-reply `..._next_reply_frame_even_a_blank_one`, the say not sent again after a blank reply.
- m2, fixed: the page now says `Your reply is in the thread of session <id>; it reaches the session when its runner is connected.`.
  Failing first: `the_page_reply_reaches_the_session_and_its_answer_returns_to_the_thread` with the old sentence received.
- m3, fixed: `sessions` marks each session `mine` when its machine is registered to the person asking, and the page shows the reply form only when `live` and `mine`.
  Failing first: `page_reply_refuses_the_thread_of_a_session_on_another_person_s_machine` found a Reply form under bea's view of ada's session; `sessions_lists_...` failed on the missing `mine` field (the fake runner's machine there is unregistered, so `mine: false`).
- m4, added: `a_cloud_say_declined_by_the_runner_it_went_through_is_sent_again_at_the_next_trigger`; it passed at once as coverage, and failed with the `liveCloud` branch of `routed` mutated away.

### Open

- m5, not fixed: `relay.ts:46-50` reads all work threads and the whole tree on each pass, and `threads.ts:210` awaits `published`, so each publish in a session's thread costs a full read.
  Reviewer's numbers: `page-reply` 923 ms and `relay` 993 ms alone on a loaded machine; a fix needs a single-thread read in the store, more than a few lines.
