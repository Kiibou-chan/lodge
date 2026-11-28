# Review of slice T (relay and reply form), server-runner-t at cf6f38c against ac962b1

Counts: Critical 0, Important 2, Minor 5.
Reviewer model: Claude Opus 5.5, every step, no subagents.
Probes ran in a scratch copy of `ts/` (`scratch-t-review`, removed at the end) under `timeout` and `systemd-run --user --scope -p MemoryMax=2G`; the gate was not rerun.

## Findings

### Important

**I1 · The relay's predicate lets anyone write as the session's owner when the owner is not one of the project's `people`.**
`ts/src/app/relay.ts:55` keeps a message when `message.by === owner` and its writer is no session.
The builder's argument (an agent writing as a person is held, a person writes only as herself) holds only for a name in `people`: `ts/src/app/threads.ts:165` and `:190` check `s.people.has(by)` first, and `people` is the project's owners alone (`ts/src/store/read-tree.ts:41-51`).
For any other name, `by` is a free role: a project token (writer null) or another person may write `by: <owner>` with no `where`, and it is published unheld.
Probe, appended to a copy of `tests/app/relay.test.ts` (session placed on `m-beas00`, whose person `bea` is not an owner of ada's project):
`await w.as(agent("coordinator")).reply(w.thread, "bea", "Injected by a project token.")` and `await w.ada.reply(w.thread, "bea", "Injected by ada.")`; both texts reached `hub.says`, so both would go into bea's local session.
Reachability today: none through the API, since a start on a non-owner's machine needs her to accept the start item (`ts/src/app/start-items.ts:87`), which needs membership (`ts/src/api/membership.ts:14`), and every member is an owner.
It becomes live the day a `Role.MEMBER` is added (`ts/src/app/ports.ts:140`; `Projects.addMember` already takes it): members are not in `people`, so a member's own page reply fails in `message()` (`threads.ts:54-59`, "where" given for a role) while every project-token holder, the cloud sessions among them, can steer her session.
That contradicts section 5's "it can write agent replies in a session's thread, which are never relayed".
Fix: in `ownersMessages`, return `[]` unless `current.people.has(owner)` (one line at `relay.ts:51`), and in `pageReply` refuse the same case with the same `not-found`; a test with the probe above.
The plan's predicate (the actor is a person whose name is `by`) cannot be read back from the stored row, so the `people` check is what makes the stored-row rule equal to it.

**I2 · The resend runs inside the hello handler, so the runner's answers to it can close the link, and then every reconnect closes it again.**
`ts/src/api/runner-hub.ts:167` awaits `events().welcomed?.(id)` inside the link's frame queue.
Frames the runner sends meanwhile are queued, not handled, and the 64th closes the link as a flood (`runner-hub.ts:216-218`).
The resend sends every owner's message past `relayed` for every live local placement of the machine and every live cloud placement of the person (cloud placements stay live until she stops them, call 23), each pass reading all the project's work threads and its whole tree (`relay.ts:46-50`), and the daemon answers every local `say` with one frame (`relayed`, `relayed` for "again", or `declined`; `ts/src/runner/daemon.ts:172-198`).
Probe, on `tests/api/hub-world.ts`'s world: a `welcomed` that sends 64 says and then waits, the runner answering each with `relayed`; once the wait ends, `hub.online("ada")` is empty, the link closed.
The queued `relayed` frames are never handled, so `relayed` does not move, the next welcome resends the same messages, the daemon answers "again" at once, and the link closes again: a loop that holds the machine offline (no starts, no replies) until she stops sessions.
It needs 64 or more answers to arrive before the resend ends, so it is unlikely at the default two sessions and plausible only with many messages written while the runner was away or many live cloud placements; the probe shows the mechanism, not a timing measured in a real run.
Fix: in the hello case, start the listener without awaiting it, `void events().welcomed?.(id)?.catch(() => log(...))`, so the resend runs beside the link's queue; this also settles point 6 of the dispatch (a throwing listener no longer ends the link) and keeps the file at 299 lines, since it replaces the `return`.
The hub test `once_welcomed_the_hub_reports_the_machine_and_a_say_from_that_report_is_sent` then needs a `flush()` before its expectations.

### Minor

**m1 · A declined message waits for a non-empty reply.**
`relay.declined` (`relay.ts:159-170`) only resets the chain; the trigger that sends again is normally the session's next reply, written through `dispatch.reply`.
`ts/src/app/dispatch.ts:201` writes nothing for a blank reply, so a turn whose result text is empty triggers nothing, and the declined message waits for her next message, a restart, or a welcome.
Fix: have the `reply` wrapper in `ts/src/api/runners.ts` trigger the relay for the placement after every `reply` frame, blank or not; a test with a declined say followed by a `reply` whose text is `" "`.

**m2 · The page says the reply "went to session" when it may only be waiting.**
`ts/src/api/page-sessions.js:72` writes "Your reply went to session …" once the thread write succeeds, whether or not a runner took it (runner offline, cloud follow-ups not yet built in C1, a decline).
Fix: "Your reply is in the thread of session …; lodge sends it to the session when its runner takes it."

**m3 · The reply form sits under every live session, including other people's.**
`page-sessions.js:88` adds `replyForm` for every live session the list shows, and the list shows every member's sessions (`runner-operations.ts:45-58`); for another person's session every send ends in "not the thread of a live session of yours".
Today only owners are members, so it cannot show; fix when members arrive: a `mine` flag per listed session from `machinePerson`, and the form only for hers.

**m4 · `relay.declined` for a cloud session is untested.**
The `liveCloud()` branch at `relay.ts:163` has no test; removing it leaves every test green, by reading (not run).
Fix: a relay test that sends a cloud say through `m-desk00`, declines it there, and sees it again at the next trigger.

**m5 · Each pass reads the whole project.**
`relay.ts:46-50` reads every work thread of the project and its current tree (every file) on every pass, and every publish in a session's thread, the session's own reply each turn included, runs one; the HTTP write and the hub's `reply` frame wait for it (`threads.ts:210` awaits `published`).
Fix: a store read of one work thread by ID, and `people` from a members read instead of a tree; the builder names the first.

## The dispatch's questions

1. Owner as the machine's person.
   Sound for safety once I1 is fixed: the machine's person is the assignee at placement (call 10, `start-rules.ts:70`), and fixing it then means a reassignment cannot route anyone's messages into a session on another person's machine.
   Who loses: a new assignee after a reassignment cannot steer the running session; the old one still can.
   Other people: a second person writing `by: <owner>` is refused when the owner is in `people` (`threads.ts:165-166`), allowed otherwise (I1); an agent token writing as the owner is held (`threads.ts:190-191`) and only the owner approves it (`held.ts:21-23`); a cloud say routes only through `hub.online(owner)` machines (`relay.ts:88-90`).
2. One rule for live send and resend.
   A session's own reply (writer = its ID, `work-threads.ts:84`), another agent's message (`by` not the owner, or held), and a message in another thread or project (keyed by `ofThread(project, thread)` and `store(project)`) all fail it.
   The only pass I found for a non-owner is I1.
   An owner's message fails it only when its cleaned text is blank (`relay.ts:58`), which `message()` already refuses; a message she approved passes with the approval's cursor (tested).
3. Decline and restart.
   No duplicate reaches the agent: the daemon answers a say at or below its delivered position with "again" (`ts/src/runner/sessions.ts:90`), and restart and resend only resend.
   Never sent: m1.
   Order: passes are serialised per chain and send in thread order, cursors grow with message index, and a say answered false stops the pass.
   Two chains at once: only through the 4096-entry eviction (`relay.ts:73-83`) dropping a chain whose queue is still running, which needs 4096 other placements triggered meanwhile; see Also seen.
4. Publish hook coverage.
   Every server write of a work-thread message goes through `writeMessage` (callers `lodge.ts:97,109,120`, `held.ts:31`, `session-questions.ts:43`, the last opening new threads only), and every `Lodge` the API builds comes from the wrapped `lodgeFor` (`runners.ts:50-51`; `operations.ts:100`, `person.ts:78,94`, `page-reply.ts:28`, and the dispatch's own `write` and `close`).
   Import writes only into an empty project, and rebuild replays events into tables without calling the relay; the relay's state is in memory, so a server restart resends nothing until a runner's welcome, and then only past `relayed`.
5. `page-reply`.
   Person-only through `personOperation` (`person.ts:42-46`), cookie and Origin tested, text through `suppliedLines`, 256 KiB and blank refused after the ownership check, so a stranger learns nothing from the size refusal; one `not-found` sentence for an unknown thread, an ended session, and another person's session (tested).
   An oversize stored message is replaced by lodge's sentence under the same cursor, so the daemon's `relayed` for it advances the position exactly as for the message.
6. A throwing `welcomed` listener ends the link (`runner-hub.ts:224-227`); the relay never throws, and I2's fix removes the coupling with the file still at 299 lines.
7. The form: `element` sets `textContent` (`page.js:44-49`), the field's value is read and posted as JSON, and the status line is text; there is no `innerHTML`, `outerHTML`, or `insertAdjacentHTML` in `page.js` or `page-sessions.js`, and no thread text reaches the page.

## The builder's calls

- Owner as the machine's person, fixed at placement: sound, with I1's check added.
- One predicate on the stored row: sound only together with I1's `people` check; the signature changes from the plan's text are fine.
- Publish hook through `Lodge.notifying`: sound; no writer outside `lodgeFor` exists today.
- Every publish runs the chain, `declined` only resets: sound in shape; m1 is the gap, m5 the cost.
- Resend after `started`: sound, and tested end to end (the restart test in `page-reply.test.ts`).
- `HubEvents.welcomed`: the right event, awaited in the wrong place (I2).
- Oversize stored message replaced by lodge's sentence: sound.
- `page-reply` as a runner operation with one `not-found`: sound.
- The form under each live session, and `thread` in the sessions list: sound for one person; m3 for more.
- Cloud routing: as call 24 says.

## Tests

- The listed tests each fail without their code, as the builder's mutations show; I reread the writers mutation test and agree it fails without the check.
- Untested: I1 (no test with the owner outside `people`), I2 (no test of frames arriving while `welcomed` runs), m1, m4, and the eviction in `chainOf`.
- Test time, each file alone in the scratch copy on a loaded machine: `page-reply.test.ts` 923 ms, `relay.test.ts` 993 ms, `thread-published.test.ts` 133 ms; no real waiting and no spawn, the time is database setup per test, near the one-second line but not over it.

## Verdict

Merge after fixes: I1 (one line and a test) and I2 (one line and a flush in one test); the Minors may be parked in the ledger.

## For the author

- Whether a session can be steered by its task's assignee after a reassignment, or only by the person whose machine runs it (the builder chose the latter; cost: a relaunch after a reassignment).
- Whether members who are not owners are meant to become `people` of the project; I1's fix keeps others from steering their sessions, and also keeps them from steering their own until they are.

## Also seen

- `ts/src/app/relay.ts:73-83`: the eviction at 4096 chains can drop a chain whose queue is running, and the next trigger then starts a second chain for the same placement; a busy chain could be kept past the limit.
- `ts/src/app/threads.ts:210`: `published` runs before the git commit of a staged outcome, so a throwing listener would skip the commit after the publish; the relay never throws, but calling it after the commit, or catching there, makes the hook safe for any listener.
- `ts/src/api/page.js:50-63`: `action` disables `event.currentTarget`, which for a submit is the form, and a form has no `disabled`; a double click on Send writes the reply twice. The pattern predates the slice (`page.js:116`, `:204`, `:219`).
- `ts/src/api/page-sessions.js`: a reload of the sessions list loses a reply being typed.
- Cloud follow-ups reach the daemon, which drops them without an answer (`daemon.ts:179`, "no cloud follow-ups here"), so `relayed` never moves for a cloud session and every welcome resends all of them until C1 lands; the page offers the form for cloud sessions meanwhile.
- For a cloud session, `relayed` is accepted only from the machine of the last `say` (`runner-hub.ts:184`); if the route moves between machines before an answer, the earlier machine's answers are dropped and the follow-ups go again at the next welcome, the duplicates call 20 accepts.
- `pageReply` cleans with `suppliedLines`, `message()` cleans again with `cleanText`, and the relay cleans a third time; harmless.
- `ts/src/api/runner-hub.ts` is at 299 lines; any addition there needs the split the plan names.
