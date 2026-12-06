# lodge

Knowledge tool for agent-built software: decisions and specification entries, levelled reads, a check.
Authority: `lodge spec`; the plan argues from it, never over it.
Run `uv run --frozen --quiet lodge waiting` at the start of a session and answer what waits for an agent first.
Read decisions and her rulings with `lodge show` and `lodge search`; her own decisions have `decided_by: author` (`lodge search --by author`).
The entries are agent text written from the design documents (the first approved by her, the viewer design by the advisor, d-7w5aq0), awaiting her confirmation through the viewer.
Three design documents (`docs/superpowers/specs/2026-10-29-lodge-design.md`, `docs/superpowers/specs/2026-10-31-lodge-viewer-interaction-design.md`, and `docs/superpowers/specs/2026-11-02-lodge-server-design.md`) are frozen history.
Read through lodge, never by opening record files; run `uv run --frozen --quiet lodge guide` for the writing rules.
Drafts go under `.drafts/`, and `lodge add --dry-run` precedes every `lodge add`.
Open plans in `docs/superpowers/plans/`, each with `-progress.md` (the ledger) and a folder of briefs, reports, and reviews.
Plan's last task merged → same branch `git mv`s plan, progress, folder to `docs/superpowers/plans/done/`, links fixed (`git grep 'plans/<file>'` = 0 outside `done/`).

## Commands

`sh scripts/check.sh` (the whole gate: ruff format, ruff, mypy strict, vulture, pytest, and once lodge holds records `lodge check --gate`) · `uv run pytest <files> -q` · `uv run lodge …`.
Code: `src/lodge/{core,app,gitstore,cli,viewer,hook}` behind front doors (`__init__.py`), wired in `src/lodge/main.py`; tests in `tests/`, `tests/structure_rules.py` the import and size rules.

## Structure checks

`tests/test_structure.py` runs in every pytest: allowed imports, front doors, no cycles, modules ≤ 300 lines, core purity, I/O confinement (LODGE-5).
There is no baseline: lodge starts clean.
Fix a violation in the code; never loosen a rule to pass.
Raising a limit or adding an allowed edge is the author's call, recorded as a decision.
In `core` and `app`, take the time and randomness through the ports; never read the clock or `secrets`.

## Hard rules

- Test-first; see each new test fail before its code; all existing tests keep passing.
- Public repository: no personal paths, machine names, secrets, or another project's records in code, tests, or docs; fixtures synthetic (a made-up project), never her words or another project's records.
- Tests never touch a real repository: git only in `tmp_path` with `GIT_CONFIG_GLOBAL` empty, `GIT_CONFIG_NOSYSTEM=1`, `git init -b main`; no network.
- Record files are written only through `lodge add`, never by hand, here too.
- The hook in `.claude/settings.json` advises on a hand edit of a record file or of a file matching a `frozen` glob in `.lodge.toml` (the three design documents and the done ledger of the first build); those files are not edited.
- User-facing text and Markdown: British English, no em-dashes, Oxford comma, one sentence per line.

## Build process (adapted from an existing project)

Plan → plan review (two angles) → one fix round → rechecks until 0 Blocking, 0 Important → preflight scan in the ledger (each task's Produces against the next tasks' Consumes) → build.
Tasks run in order on one build branch in its own worktree; each task: brief, the build loop, report, ledger line.
The build loop, per task:
- A Codex builder works from the brief and stays open for the whole task.
- A Codex code judge and a Codex documentation judge stay open beside it, with the rulebooks of `docs/rulebooks/` in their instructions (the code rules with the supplement of the task's language, and the documentation rules), and judge each new commit range as it lands.
- A commit that only fixes findings names them in a trailer, such as `Fixes: C101-2 D101-1`; the judges only recheck those fixes.
- When the builder ends its turn, a Codex plan judge reads the whole task against its brief, and a Claude Sonnet review reads it against the code rulebook.
- Findings reach the builder as they arrive; it answers each once, fixed or stands, in the task's answers file.
- Then answer rounds: one if any finding is open, a second only if an Important one still is; an Important finding still open after the second round goes to the author or the build session, with its handle and cost.

One runner for the loop is `build-loop/build_loop.py` in the author's devflow repository; any runner that keeps these rules will do.
Minors left open are parked in the ledger and taken by the next round touching those files.
Final whole-branch review (`reviewer`), fix wave through the loop, recheck (`rechecker`).
Agents in `.claude/agents/`: `reviewer` (Sonnet, plan reviews and the final review), `rechecker` (fix diffs), `integrator` (merges, rulings), `planner` (plans, fix rounds), `builder` (Sonnet, a task outside the loop).
Models: the Codex builder and judges at medium effort; Claude subagents run Sonnet or cheaper; no Opus, no Fable (author, 2026-11-14), except that the final check may run on Opus.
Every Agent dispatch passes `model`: `reviewer`'s own definition says Opus.
Escalate, never self-raise: fix round 3, or two rechecks finding new kinds of problems, → ask the author or the build session, with findings, handle, and cost.
A finding that conflicts with the plan is recorded with `lodge add` (scope `process`, `work_item` the plan), with a handle per argument and the cost if wrong in its reasoning.
The ledger line gives the decision's ID; a ruling that changes what the spec says goes to the author.

## Git

Branch per work item; `main` takes only merges, and code reaches `main` only on the author's go.
`git -c user.name="Svenja Kernig" -c user.email=20756868+Kiibou-chan@users.noreply.github.com commit` with explicit paths, trailer `Co-Authored-By: Claude <noreply@anthropic.com>`; push the branch to `origin` (GitHub) after each commit; never push `main` from a builder, reviewer, or rechecker.
