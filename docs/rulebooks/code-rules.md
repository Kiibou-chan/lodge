# Rules for reviewing code

These rules are for whoever reviews a change to code, and for the judge that checks one.
They cover what a reviewer decides by reading: what a test, a type checker, and a linter cannot decide.
Formatting, import order, and any check a usual linter already makes are out of scope; each language supplement says which tool that is.
The rules are language-neutral and the examples are TypeScript or pseudocode.
Each language adds a supplement with the rules that `code-rules.md` (the core) cannot state for every language: `code-rules-typescript.md`, `code-rules-python.md`, `code-rules-kotlin.md`, and `code-rules-julia.md`.
Where each rule comes from, and what was left out: `SOURCES-code-rules.md`.

In this file, "the change" is the set of edits under review, and "the reader" is a person who later reads the code.
A "sentinel value" is a failure returned as an ordinary value, such as `-1` or an empty string for a file that cannot be read.
A value that only means "nothing found" is an absence, not a sentinel value.
A "hot loop" is code that runs many times for each run of the program.

## Kinds of code

- **Production code**: source that ships, with the comments inside it.
- **Test code**: source that checks production code.
- **Change**: the whole set of edits, read as a diff.

A test helper, fixture, or factory is test code.
A script, build file, or configuration file is production code.

| Kind | Rules that apply |
| --- | --- |
| Production code | 1 to 12, 17, and 18 |
| Test code | 1, 2, 5, 9 to 14, and 17 to 19 |
| Change | 15 and 16 |

A rule not listed for a kind does not apply to it.
Doc comments on public names are documentation; the project's own documentation rules cover them, where it has any, and rules 9 and 10 do not.
A language supplement's rules apply to production code and test code, unless a rule says otherwise.

## Severity

- **Important**: a reader is misled, or a failure goes unseen.
- **Minor**: the rest.

Each rule says which breaches are Important; any other breach of it is Minor.
A point that is only a matter of taste, and that no rule or project file backs, is not a finding.

## Rules

Each bold title is the rule; the lines under it say how to decide.
The lines labelled Fail and Pass are examples, for example code that breaks the rule and code that meets it.
A Fail or Pass line is one example, even where it shows several short forms of the same case.
A Pass example meets every rule, not only the rule it shows.

1. **Names say what a thing holds or does.**
   Check each name against the value or behaviour it stands for.
   A name is long enough to say its purpose and short enough to read.
   A name used far from its declaration needs more words than one used within a few lines.
   Fail: `const data = get(u)`.
   Pass: `const activeUsers = fetchActiveUsers()`.
   Important where the name says something the code does not do, such as `getUser` that also creates a user; otherwise Minor.
   A reader trusts a name, so a false name leads to a wrong conclusion.
2. **One name per concept.**
   One idea has one word throughout the code, and one word has one meaning.
   Fail: `fetchUser`, `getUser`, and `loadUser` for the same lookup in one module.
   Pass: `fetchUser` everywhere.
   Minor; Important where one word names two different things.
   A reader who meets two names takes them for two things.
3. **A function does one job, and its name says which.**
   Check whether the job fits one sentence without "and", whether the body stays at one level of detail, and whether the name admits every effect.
   A function that only calls named steps in order, for one stated goal, has one job and is not flagged.
   Fail: `function validateAndSave(order: Order)` that checks fields and also builds the SQL.
   Pass: `placeOrder(order)` that calls `validate(order)` and then `save(order)`.
   There is no line limit: size matters only where a reader cannot hold the function in mind.
   Important where the name hides an effect, such as a `get` that writes; otherwise Minor.
4. **A parameter list shows the job.**
   A boolean flag that switches behaviour signals two jobs.
   Several parameters of one type, whose order a caller must remember, signal a missing type.
   A linter checks the number of parameters, so this rule does not count them.
   Fail: `render(page, true, false, 3)`.
   Pass: `renderPreview(page)` and `renderPrint(page, { copies: 3 })`.
   Minor.
   A call with bare `true` and `false` cannot be read without opening the function.
5. **Code can be understood on one read.**
   Check for nesting that hides the main path, a long chain of conditions, and a clever form where a plain one exists.
   Handle the error or empty case first and return, so the main path stays at the outermost indentation level.
   A linter counts depth and complexity; this rule is about whether the main path is easy to find.
   Fail: `if (ok) { /* twenty lines of main path */ } else { return failure }`.
   Pass: `if (!ok) return failure` followed by the main path at the outermost indentation level.
   Minor; Important where a likely misreading changes behaviour.
   Code that is slow to understand makes later bugs more likely.
6. **Solve the problem in hand.**
   Check the code this change adds for hooks, options, layers, interfaces, and parameters that nothing uses today.
   Fail: an `interface Exporter` with one implementation and three unused extension points.
   Pass: one function `exportCsv`.
   Minor.
   Speculative code costs reading time, and is often wrong once the need arrives.
7. **A failure is reported or handled, never hidden.**
   Check each `catch`, rejected promise, discarded result, and value returned in place of an error.
   Pass the failure up, handle it where the code can recover, or return it as a typed result that carries the cause.
   An absence returned as a value is allowed where its type names the absence.
   Absence must be an ordinary outcome, such as a lookup that finds nothing.
   A failure that has a cause, such as an unreadable file, throws or returns a typed result instead of a sentinel value.
   Fail: `try { await save(order) } catch {}`, and `return -1` when a file cannot be read.
   Pass: let `save` throw, and `find(id): Order | undefined` for "no such order".
   Where a failure is ignored on purpose, a comment states why (rule 9).
   Important.
   A hidden failure shows up later, far from its cause.
8. **An error message names what failed and why.**
   The message holds the operation, the input that matters, and the cause; a wrapped error keeps the original as its cause.
   Fail: `throw new Error("failed")`.
   Pass: ``throw new Error(`Cannot parse config at ${path}: ${reason}`, { cause })``.
   Minor; Important where wrapping drops the original error, or the message is false.
   The person who reads it has the message and nothing else.
9. **A comment states a fact, and never explains an edit.**
   A comment gives a reason, a limit, a unit, an outside constraint, or the definition of a coined term, which the code cannot show.
   It does not say what was changed, what the code used to do, or who asked.
   There is no exception.
   Fail: `// Now uses a Map instead of an array, as agreed in review`.
   Pass: `// The API sends ids as strings, so compare as strings.`
   Important where the comment is false or out of date; otherwise Minor.
   History belongs to version control, and an edit note is wrong once the next edit lands.
10. **Self-explanatory code has no comment.**
    A comment that repeats the code, or explains what a better name or a small function would explain, is replaced by that fix.
    Fail: `i++ // add one to i`.
    Pass: no comment, or a rename such as `retryCount += 1`.
    A regular expression or a hard algorithm may carry a comment that says what it does.
    Minor.
    A comment that restates the code doubles the text to keep in step.
11. **No dead code.**
    A linter finds unreachable code and unused variables.
    Check code that is already there for what a linter cannot find:
    - Commented-out code.
    - An unused public function in an application; a library's public API has callers outside the code.
    - A parameter or flag that no caller varies.
    - A TODO that the change has already done.
    Fail: `// const old = legacyParse(x)` kept "just in case".
    Pass: the line deleted; version control holds it.
    Minor; Important where a reader would take the dead code for live behaviour.
    Dead code gets read, maintained, and misread.
12. **One copy of each piece of logic.**
    Where the same logic stands in two places and a change to one forces a change to the other, it moves to one place.
    Two pieces that only look alike, and change for different reasons, stay apart.
    In a test, a little duplication that makes the test clearer stays.
    Fail: the same discount rule written in `cart.ts` and `invoice.ts`.
    Pass: one `applyDiscount`, called from both.
    Minor; Important where the copies already disagree.
    A wrong shared abstraction costs more than a copy, so check both ways.
13. **A test fails when the behaviour breaks.**
    Check whether each test asserts what a caller can observe, such as a result or an effect, or how the code gets there.
    Fail: `expect(repo.save).toHaveBeenCalledTimes(1)` as the only check of `placeOrder`.
    Pass: `expect(await orders.find(id)).toEqual(order)` after `placeOrder`.
    Important where a test cannot fail, for example one with no assertion, or one that asserts a value the test set up itself.
    Minor where it breaks on a harmless refactor.
    A test that cannot fail gives false confidence.
14. **A test is simple, and its failure explains itself.**
    Check four points:
    - One behaviour per test.
    - A name that states the behaviour.
    - No logic in the body that mirrors the code under test, and no loop that hides which case failed.
    - A failure message that shows the actual and the expected value, where the test writes its own check.
    A table of cases, with one name per row, is not a loop that hides the failing case.
    A framework matcher such as `toEqual` already prints both values.
    Fail: `it("works", ...)` holding six unrelated assertions.
    Pass: `it("rejects an order with no lines", ...)`.
    Minor.
    A failing test is read with no other context, so its name and message must say what broke.
15. **The change carries its tests.**
    New or changed behaviour has a test in the same change, including each error path and edge case the code adds.
    Fail: a new `throw new Error("empty cart")` with no test that reaches it.
    Pass: a test that calls `checkout([])` and expects that error.
    Important where new behaviour or a new error path has no test; Minor where only an edge case is missing.
    A test promised for later is usually not written.
16. **One purpose per change.**
    Check whether every edit serves the stated purpose of the change.
    A rename, a reformat, or a fix of another bug goes in its own change.
    Fail: a bug fix that also reformats two other files.
    Pass: the fix alone.
    Minor.
    Where no stated purpose or diff is given, mark this rule unchecked.
    Mixed changes are hard to review and hard to revert.
17. **Follow the code around it.**
    Where the project has a style guide, the guide decides.
    Where it is silent, the code matches the files nearby.
    Fail: new code that throws on a bad input in a module where every other function returns a `Result`.
    Pass: new code that returns a `Result` as its neighbours do.
    Minor.
    A finding quotes the guide or the nearby line; without one, the point is a preference and is not a finding.
    A reader who meets two styles in one module cannot tell which one is meant.
18. **Prose in code follows the house writing rules.**
    A comment, error message, log line, and test name follow the project's writing rules; where the project names none, they follow these.
    - British English.
    - No em-dashes; use a comma or a new sentence.
    - An Oxford comma.
    - Plain words first.
    - A coined term is defined at first use.
    A name that must match an outside API keeps that API's spelling.
    Fail: ``throw new Error("Failed to utilize the cache — retrying")``, and `// Skip tombstones.` where the code never says what a tombstone is.
    Pass: ``throw new Error(`Cannot read the cache at ${path}: ${reason}; the build retries`)``, and `// A tombstone is a row marked deleted but not yet purged; skip it.`
    Minor; Important where an undefined coined term sits in an error message that a user reads.
    A reader takes the prose in code as the project's voice, so one voice keeps error messages and comments clear.
    These rules are the author's own, not drawn from a published guide.
19. **A test double replaces only what a test cannot run for real.**
    Check each mock, stub, and fake against what it replaces.
    Use the real object where it is fast and deterministic; replace a network call, a clock, or a slow store.
    Fail: a mock of the `PriceCalculator` class, which is pure and fast, with the test asserting the mock was called.
    Pass: the real `PriceCalculator`, and a fake for the payment gateway.
    Minor; Important where the mock supplies the very value the test then asserts (rule 13).
    A test that mostly checks its mocks breaks on refactors and misses real bugs.

## Judging code

A session that wants code judged starts a subagent with a message like this (the dispatch), filled in:

> Read `<rulebook directory>/code-rules.md` and follow its sections "What the judge does" and "What the judge returns".
> Read the supplement for the language of the code, in the same directory: `code-rules-typescript.md`, `code-rules-python.md`, `code-rules-kotlin.md`, or `code-rules-julia.md`.
> Project: `<path>`; its style and writing rules: `<path or section>`.
> Code: `<paths, or the change to read>`; its language: `<language>`; its stated purpose: `<one sentence>`.
> Report file: `<path>`.

### What the judge does

You are a judge: a subagent that checks code against `code-rules.md` and the supplement for the code's language.
Your report goes to the session that started you, which uses it to fix the code.
The dispatch names the rulebook directory, the code, the project, the language, and a report file.

You may read this file, the supplement of the code's language, the code the dispatch names, and the files that code points to.
You may run read-only commands such as `grep` and `wc`.
You write only the report file; you do not edit the code.
The author decided the rules, so you apply them as written.
Where you think a rule is wrong, or see a fault that no rule covers, add one line saying so at the end of the report.
That line is the "rule is wrong" line.

1. Decide each file's kind from "Kinds of code"; the kind sets which rules apply.
2. Read the project's own style and writing rules, which the dispatch names, for rules 17 and 18.
3. Apply each rule that applies, function by function and test by test.
   Use the core and the supplement of the file's language.
   Where the code is in several languages, read the supplement of each and apply it to the files in that language.
   Where a language has no supplement, apply the core only and list `Unchecked: <language> · no supplement`.
4. Apply rules 15 and 16 once to the whole change, and report them with the file name `change`.
5. Write each finding to the report file as you find it in steps 3 and 4, so nothing is lost if you stop.
6. Judge only what the code and files say.
   Where you cannot tell whether a failure is hidden on purpose, or whether a name is false, read the callers first.
   If you cannot read the callers, list the point as unchecked and say why.

A finding cites exactly one rule: the most specific one.
A supplement rule is more specific than a core rule, and rule 17 is the least specific of all.
Where two rules of equal standing fit, cite the one that names the cause.
For example, a mock that makes a test pass is rule 19, not rule 13.
Report no finding that no rule covers; put it in the "rule is wrong" line at the end of the report.

### What the judge returns

One line per finding:

- `- [ID] Important|Minor · file:line · rule · what is wrong · a fix`

- The ID is a short label such as `F1`.
- The rule is `C` and the core number, such as `C7`, or the supplement's prefix and number, such as `TS3`.
- "What is wrong" quotes the words or code at fault.
- The fix is the replacement, or what to add or remove, such as a missing test or a change to split.
- A finding about the whole change uses line 1, with the file name `change`.

Where the code breaks no rule, the report says `No findings.`
Where you cannot read a file, or did not apply a rule or a supplement to it, list it as `Unchecked: <file or rule> · <why>`.
The session that reads your report takes an item not listed as unchecked to be clean, so list every item you did not check.
Never count an unchecked item as clean; there is no exception.
Where a rule is unclear for a case, do not guess; report it as `Unclear: <file:line> · <rule> · <the code in question>`.
If the dispatch names no report file, or you cannot write it, put the findings in your reply and say so first.
Your reply gives the number of findings, the number unchecked, and the report's path.
