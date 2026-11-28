# Slice W report: the waiting list across projects

Model: Claude Opus 5.5 (claude-opus-5-5), one builder, branch `server-tasks-w`.

## Findings before building

- Who may ask: the command has no way to act as the person.
  `cli/client.ts:15-22` sends only `Authorization: Bearer <LODGE_TOKEN>` and never a cookie or `Origin`; `api/session.ts:11-21` needs both the `lodge_session` cookie and `Origin` equal to the setup origin.
  So the API operation is person-only and the page lists it; `lodge waiting --all` only answers where the list is (see below).
- Membership: person operations check no membership today (`api/person.ts:116-123` filters `held` by name only); the new operation walks `projects.names()` and keeps a project only when `projects.members(project)` holds the person.
- Specification against plan: s-paf12c lists "steps waiting on a go" from build step 2, while s-nfgv2t puts the workflow step needing a go at build step 5 and the plan has no steps on a go.
  The two entries disagree with each other; nothing in build step 2 can wait on a go (no workflows), so the list carries no such kind and adds it as one more case later.
  s-paf12c also names session questions, which the plan puts in slice E (wave 3); that is a split, not a disagreement.

## Progress
Commits on `server-tasks-w` (all pushed): ce7e9af (app), 4132734 (API), 81ffc83 (page), 58def53 (command), 4bf5a07 (second steering: `presentHeld` to app, the command's sentence).
All files 100644; `git diff c5632f3 --summary` shows seven new files, all `create mode 100644`.

## What was built

- `ts/src/app/present-held.ts` (95 lines): `presentHeld` and its draft rendering, moved from `api/person.ts` unchanged in output and now typed; the `held` operation and the waiting list both read it.
- `ts/src/app/waiting-across.ts` (181 lines): `WaitingKind`, `WaitingItem`, `waitingOf` (one project), `waitingAcross` (the join); `Lodge.waitingFor(project, person)` in `ts/src/app/lodge.ts:55-57`; front door exports `WaitingKind`, `waitingAcross`, and `presentHeld`.
- `ts/src/api/person.ts` (103 lines): person-only operation `waiting-across` (no fields), through the existing guard, so an agent token gets 403 "only the signed-in person may waiting-across".
- `ts/src/api/page.html`, `ts/src/api/page.js` (256 lines): heading "Waiting for you" with a plain `<ul id="waiting">`, one `li` per item ("project: kind: question", About, Asked by, Options when any), "Nothing waits for you." when empty; no new layout or styling.
- `ts/src/cli/grammar-records.ts`, `grammar.ts`, `commands.ts`: `lodge waiting --all` parses to its own command kind `waiting-all` and answers one sentence, exit 2, without a server call: "lodge: the waiting list across projects is on the server's page at <url>/, for the signed-in person".
  `TOP_HELP` (`cli/grammar-data.ts:5`) is untouched; only `lodge waiting -h` gains the `--all` line.
  `lodge waiting` without the flag parses to `{ kind: "waiting" }` as before and its output path is untouched (`tests/e2e/waiting.test.ts` passes unchanged).
- Tests: `ts/tests/app/waiting-across.test.ts` (kinds, order, membership, holds for others and agent-waiting threads left out, every field), `ts/tests/api/waiting-across.test.ts` (two projects with each kind through the cookie, a non-member project with a waiting thread contributing nothing, agent token refused), `ts/tests/api/page-waiting.test.ts` (page lists an item, says when nothing waits), `ts/tests/cli/waiting-all.test.ts` (parse and help), `ts/tests/e2e/waiting-all.test.ts` (refusal with a token, and with the server unreachable, proving no call).
  Existing tests edited only where a list names every export or operation: `tests/app/front-door.test.ts` (three names), `tests/api/page.test.ts` (one operation).

## Types, verbatim

```ts
export const WaitingKind = {
  HELD: "held draft",
  CONFIRM: "decision to confirm",
  THREAD: "thread",
} as const;
interface WaitingAbout {
  readonly id: string;
  readonly title: string | null;
}
interface WaitingAnswer {
  readonly operation: string;
  readonly fields: Readonly<Record<string, string | number | readonly string[]>>;
  // The body fields the person supplies.
  readonly needs: readonly string[];
}
interface WaitingCommon {
  readonly project: string;
  readonly question: string;
  // Empty unless the asker gave options.
  readonly options: readonly string[];
  readonly about: WaitingAbout | null;
  readonly by: string;
  readonly at: string;
  readonly answers: readonly WaitingAnswer[];
}
export type WaitingItem =
  | (WaitingCommon & { readonly kind: typeof WaitingKind.HELD; readonly held: number })
  | (WaitingCommon & { readonly kind: typeof WaitingKind.CONFIRM; readonly decision: string })
  | (WaitingCommon & { readonly kind: typeof WaitingKind.THREAD; readonly thread: string });

export async function waitingAcross(
  projects: Pick<Projects, "names" | "members">,
  sourceFor: (project: string) => Promise<WaitingSource>,
  person: string,
): Promise<readonly WaitingItem[]>
// WaitingSource = { waitingFor(project: string, person: string): Promise<readonly WaitingItem[]> }, met by Lodge.
```

Extending for slice E: add a `WaitingKind` value, one union member, a collector beside `threadItems`, and its spread in `waitingOf` (`ts/src/app/waiting-across.ts`), plus one case in `key`; the switch in `key` fails to compile until the new kind is handled.
`WaitingItem` is not on the front door (knip: no reader outside app yet); export it when a reader appears.

## Coordinator steering, how each landed

1. `options` is `readonly string[]` on every item, always `[]` today.
2. Held thread messages are items: `heldItem` covers `HeldMessage` (question = the message text, about = the thread's record or the ref's record), tested in `tests/app/waiting-across.test.ts` ("Whole.").
3. Page: a plain list under one heading, no styling.
4. File modes: committed with `core.fileMode=false`; every file of the slice is 100644, nothing to fix.

Second steering:

1. The flag stays only as a pointer: one sentence naming the page, no call, no new credential.
   Question for the author: should the command get a person credential (for example a person token issued from the page) so `lodge waiting --all` can list from a terminal? Today it cannot, by `cli/client.ts:15-22` against `api/session.ts:11-21`.
   If the author prefers no flag at all, removing it is the three small hunks in `cli/grammar-records.ts`, `cli/grammar.ts`, `cli/commands.ts` and the two `waiting-all` test files.
2. Already so: `confirmItems` keeps a decision only when `derived.awaiting.get(id)` names the person.
3. `presentHeld` moved to `app/present-held.ts`; the held item's question is its drafts' titles from `presentHeld` (or the message text), so there is one rendering.
4. `TOP_HELP` untouched.

## Decisions the plan did not settle (mine)

- Command: the pointer answers locally rather than calling the server, since no credential the command holds can pass; cost if wrong: a later person credential needs the call added (one case in `commands.ts`).
- Order: oldest first by the item's moment (held: the hold's stamp; confirm: the decision's date; thread: the last message's stamp), ties by project, kind, then ID; the oldest question has waited longest. Cost if wrong: one comparator.
- Threads: an open thread where an agent spoke last is listed for every member of its project, as today's per-project `waiting` lists it for "the author"; cost if wrong: in a project with several people, each sees every such thread (no project has more than one person today, `addMember` has no caller).
- Decisions to confirm: only those `derived.awaiting` flags for this person by name, not every flagged one.
- Held add: question = the drafts' titles from `presentHeld` joined by "; " (file name for a draft that does not parse), about = null, since the record does not exist yet.
- Answers carry the operation, the identifying fields, and the fields the person supplies (`approve`/`decline` for holds, `confirm` with `words`, `reply` with `by`, `text`, `where`).
- Membership is checked in app (`waitingAcross` calls `projects.members`), not in the store; one query per project.

## Gate

Last `sh scripts/check-ts.sh` (after 4bf5a07's changes): exit 0; biome and tsc clean, depcruise "no dependency violations found (374 modules, 1424 dependencies cruised)", knip clean, bun test "2164 pass, 0 fail, Ran 2164 tests across 197 files".
An earlier run had the known `challenge-limit` timeout, which passed alone.

## Environment note

The worktree's files show mode 700 on disk and git listed 1840 files as mode changes 100644 to 100755 (not from this slice); I committed with `core.fileMode=false` and touched none of them.

## Fix round 1

Commit 0901a93 on `server-tasks-w`, pushed; files 100644; model Opus.

- I1: `tests/app/waiting-across.test.ts` adds person `bea` and decision d-cccccc awaiting her (d-dddddd narrows it); test `waiting_across_leaves_out_a_decision_waiting_on_another_person`. With the filter at `ts/src/app/waiting-across.ts` replaced by `() => true`, 3 tests fail, the new one included; restored.
- M1: test `waiting_across_breaks_ties_by_project_then_kind_then_key` (equal `at`, held numbers 2 before 10, thread IDs, then project beta). Fails with the project, kind, and key tie-breaks dropped; restored.
- M3: `page.js` `waiting()` catches a failed request and writes one `li`, "The waiting list could not be read: <message>"; tokens and held sections still draw. Test `page_draws_the_rest_when_the_waiting_list_fails` (`projects.members` throws, so the server answers its 500 "the server failed; see its log").
- M4: Approve and Decline both `await waiting()` after success. Tests `page_redraws_the_waiting_list_after_approve` and `..._after_decline` fire the button and the form through the fake Node (now with listeners, `parent`, `remove`, `find`).
- M6: no split in the data. `decision.date` goes through `core/fields.ts` `readDate`, which always yields a stamp: a bare day is accepted only on imported records and becomes `T00:00:00+00:00`. Held `at` and an agent message's `when` come from `stampOf`. So `at` is one kind of value, a stamp, for all three kinds; `moment` keeps its day and `+Infinity` arms only as a guard against malformed input.
- Not taken, as instructed: M2, M5, M7, M8.

Gate: `sh scripts/check-ts.sh` 2168 pass, 1 fail, the known `challenge-limit` timeout (load average 18). Alone with `--timeout 60000` it passes, 2 of 2.
