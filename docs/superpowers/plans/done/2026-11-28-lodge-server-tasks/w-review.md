# Review of slice W (server-tasks-w, 4bf5a07)

Model: Claude Sonnet 5.5 (claude-sonnet-5-5).
A scratch copy (probe tests removed afterwards).
Slice tests (13 across 5 files) pass; `tests/structure` 225 pass in the scratch copy.

## Blocking

None.

## Important

### I1. The "confirmation waiting on another person" filter is untested (mutation survives)

`ts/src/app/waiting-across.ts:97` (`.filter(([, people]) => people.includes(person))`).
Mutation `people.includes(person)` -> `true` leaves all 9 slice tests green.
No fixture has two people in one project (`ts/tests/app/waiting-across.test.ts` uses owner-only `Map`s; `ts/tests/api/waiting-across.test.ts` has only `ada` in `work`), so a decision flagged for someone else is never present.
This is one of the explicit "never shows" requirements (plan call 8, s-yenn11).
Behaviour is right today: a scratch API test with `bea` added by `projects.addMember("work", "bea", Role.OWNER, {kind: "person", name: "ada"})`, a held draft by bea, and a narrowing of ada's decision showed ada only the decision to confirm for herself, not bea's hold.
Smallest fix: in `tests/app/waiting-across.test.ts` give `alpha` a second person whose decision a narrowing flags, and assert ada's list lacks it.

## Minor

### M1. Tie-break order untested

`ts/src/app/waiting-across.ts:168-172`.
Mutation dropping the project, kind and key tie-breaks (leaving only `moment(a.at) - moment(b.at)`) passes all tests.
"Stable" is a stated requirement; with the fixed clock in the API world every held item shares one `at`, so ordering rests on the key alone and nothing pins it.
Fix: one app test with two items of equal `at` in different projects and kinds, asserting project, kind, then key order.

### M2. `lodge waiting --all` is a pointer, not the listing the plan names

`ts/src/cli/commands.ts:145-148`.
Plan W says "A person-only operation and `lodge waiting --all`" that spans projects; the command lists nothing and exits 2.
Reasoned (no cookie from the CLI, `cli/client.ts:15-22` vs `api/session.ts:11-21`) and steered by the coordinator, and the sentence is honest.
Exit 2 matches `CliError`'s default, which every non-conflict server refusal also uses (`cli/client.ts:65`), so it is consistent.
Residual: it still runs `readSettings(repositoryRoot(io.cwd))` and `serverOf` first, so outside a repository it fails with "is not inside a git repository" rather than the sentence; harmless.
Open for the author: whether a person credential for the CLI is wanted (the builder's question stands).

### M3. One failing project empties the whole page

`ts/src/api/page.js:168-178` and `:213`.
`waiting()` is awaited before `tokens()` and the held sections; if `waiting-across` errors (for example `readChecked` throws for one member project), `result()` throws, `refresh` aborts, and the tokens and held lists never draw.
Before this slice the page's other sections did not depend on this call.
Fix: catch in `waiting()` and write the message into the list, or call it last in `refresh`.

### M4. The page list goes stale after an action

`ts/src/api/page.js:168`; approve, decline, and token actions do not re-run `waiting()` (only `refresh` does).
An approved hold stays listed until reload.
Fix: call `waiting()` after approve and decline succeed.

### M5. Untested paths

- Held thread message with `text: null` (a close): `question` is `""` (`waiting-across.ts:68`), and the page prints "project: held draft: ".
- Held add whose draft is a problem draft (uses `d.name`), held add of zero drafts (empty question).
- A held message whose ref is a work-item or ambiguous (`aboutRef` returning `null`).
- Page: the `Options` line (never reached, `options` is always `[]`) and an `About` with a null title.
- A project with several people: every member is shown every agent-spoke-last thread (builder's recorded decision; no test pins it).
- The page test uses a fake `Node` with no HTML parsing; it proves `textContent` is used (an `innerHTML` mutation would empty the lines) but not that markup survives.
  Manually confirmed over the API: a title `<b>x</b> & <img src=x>` and a message `<script>1</script>?` come back as plain strings, and `element()` (`page.js:33`) sets only `textContent`.

### M6. `at` mixes formats

Confirm items carry a day (`d.date`, "2026-10-28"), the others a stamp.
Ordering is right (`orderInstant` maps a day to midnight UTC), but the field is not one shape for the reader.
Optional: leave as is and document in the front-door comment, or normalise to a stamp.

### M7. Held add items have `about: null`

`waiting-across.ts:81-88`.
A held draft that narrows or replaces an existing decision could name it; spec s-raw3fj asks for "enough task context".
The record does not exist yet, so null is defensible; mention in a comment or leave.

### M8. Pre-existing, noted only

The `answers` point at `approve`, `decline`, `confirm`, and `reply`, which person operations run for any project name without a membership check (`api/person.ts`, the builder's own finding).
The new list leaks nothing, but the answer operations do not enforce what the list implies.
Not this slice.

## Checked and fine

1. Who sees what.
   - `personOperation` throws 403 before `Args` for an agent actor; the test pins the body.
   - `waitingAcross` skips a project unless `members(project).has(person)`; mutation removing it fails 5 tests.
   - Scratch probe: ada, with a project she is not in holding a draft in her name, a held draft by bea, and an agent thread, gets `{"result":[]}`, byte-identical to a world without that project.
   - Extra field `project` (existing or not) gives the same `usage` error `unknown field project`, so no name oracle.
   - Held filter (`h.person === person`) mutation fails 3 tests; the thread-side filter mutation fails 5.
2. Correctness.
   - Order is oldest first (reversal fails 2 tests).
   - `options` is `[]` everywhere (mutation fails 1).
   - Each item carries project, kind, question, about with title, `by`, `at`, and `answers`.
   - A project with nothing waiting contributes nothing.
   - `lodge waiting` (no flag) is untouched in `commands.ts`; `tests/e2e/waiting.test.ts` passes unchanged.
   - Only `lodge waiting -h` and the usage line changed, by design.
3. `presentHeld` move.
   - `app/present-held.ts` imports only `#core` and `./ports.ts`, so `app` is still pure.
   - Key order (`seq, at, by, kind, ...`) is the old one for both kinds; the scratch `held` output matched.
   - Exactly one rendering, read by `person.ts` and `waiting-across.ts`.
4. Page.
   - `page.js` is 256 lines, under 300.
   - Text goes through `element()` with `textContent`.
5. Fit.
   - `tests/structure` passes in the scratch copy.
   - `table.ts`, `.dependency-cruiser.cjs`, and `knip.json` are untouched by the diff.
   - New user-facing text is British English with no em-dashes.
   - Comments state facts.
   - tsc, biome, knip, and depcruise were not re-run (no `bunx` on `PATH`); the builder reports them clean.
