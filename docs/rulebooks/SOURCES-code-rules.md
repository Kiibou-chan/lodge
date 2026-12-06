# Where the rules for reviewing code come from

The rules are in `code-rules.md` and four supplements; this file is for whoever changes them, not for the judge.
The sources are plain-text copies of the pages, made on 2026-12-05 and numbered as in the list below.
Each quote is written as `source:line "text"`, with the line of the plain-text copy.
Every quote was searched for in its copy with a whitespace-tolerant search; a quote that failed was corrected or shortened.
A line number is the first line of the quote, and a quote may continue on the next line.
The two PDFs (10 and 11) have two text columns that interleave, so a quote from them is a fragment that sits whole on one line, and the text after it is described in brackets.

## Sources read

| No. | Short name | URL | How much was read |
| --- | --- | --- | --- |
| 1 | Google looking-for | https://google.github.io/eng-practices/review/reviewer/looking-for.html | All, by the author of this file |
| 2 | Google standard | https://google.github.io/eng-practices/review/reviewer/standard.html | All, by the author of this file |
| 3 | Google small CLs | https://google.github.io/eng-practices/review/developer/small-cls.html | All, by the author of this file |
| 4 | Microsoft playbook | https://microsoft.github.io/code-with-engineering-playbook/code-reviews/process-guidance/reviewer-guidance/ | All, by the author of this file; the page is dated 2024-08-22 |
| 5 | Clean code JS | https://raw.githubusercontent.com/ryanmcdermott/clean-code-javascript/master/README.md | All, by a subagent that extracted quotes by topic |
| 6 | Go review comments | https://go.dev/wiki/CodeReviewComments | All, by a subagent that extracted quotes by topic |
| 7 | Test behaviour, not implementation | https://testing.googleblog.com/2013/08/testing-on-toilet-test-behavior-not.html | The article body, by the author of this file; the reader comments were skipped |
| 8 | SWE at Google, ch. 9 | https://abseil.io/resources/swe-book/html/ch09.html | All, by a subagent that extracted quotes by topic |
| 9 | SWE at Google, ch. 12 | https://abseil.io/resources/swe-book/html/ch12.html | All, by a subagent that extracted quotes by topic |
| 10 | Bacchelli and Bird 2013 | https://sback.it/publications/icse2013.pdf | All, by a subagent; two-column PDF text, so a quote can break across lines |
| 11 | Sadowski and others 2018 | https://sback.it/publications/icse2018seip.pdf | All, by a subagent; two-column PDF text, so a quote can break across lines |
| 12 | ESLint rules | https://eslint.org/docs/latest/rules/ | All, by a subagent; the emoji flags are lost in the text, so recommended status is unknown |
| 13 | Google TypeScript guide | https://google.github.io/styleguide/tsguide.html | All, by a subagent |
| 14 | TypeScript do's and don'ts | https://www.typescriptlang.org/docs/handbook/declaration-files/do-s-and-don-ts.html | All, by a subagent |
| 15 | PEP 8 | https://peps.python.org/pep-0008/ | All, by a subagent |
| 16 | PEP 257 | https://peps.python.org/pep-0257/ | All, by a subagent |
| 17 | Google Python guide | https://google.github.io/styleguide/pyguide.html | All, by a subagent |
| 18 | Kotlin conventions | https://kotlinlang.org/docs/coding-conventions.html | All, by a subagent |
| 19 | Android Kotlin guide | https://developer.android.com/kotlin/style-guide | All, by a subagent |
| 20 | Julia style guide | https://docs.julialang.org/en/v1/manual/style-guide/ | All, by a subagent |
| 21 | BlueStyle | https://raw.githubusercontent.com/JuliaDiff/BlueStyle/master/README.md | All, by a subagent |
| 22 | Julia performance tips | https://docs.julialang.org/en/v1/manual/performance-tips/ | All, by a subagent |

A subagent's quotes are copies from its reading; the check above is what makes them quotable.
Quotes from ESLint are descriptions of its rules, which are cited only to show that a linter already makes a check.
The author's standing rules, her global `CLAUDE.md`, are a source too: they are named "author" where a rule rests on them.

## What the two studies say about which rules matter

The rules are ordered and weighted by what review finds in practice, so a judge's time goes to the points that matter.

- Source 10 sorted 570 review comments: "code improvement" was the largest group, 165 (29 percent), against 78 (14 percent) for defects.
  - 10:328 "Code improvements are comments or changes about code" (the definition goes on to name readability, commenting, consistency, and dead code removal)
  - 10:458 "165 (29%) comments, is code improvements."
  - 10:457 "Review comments about defects are few, comprising"
  - Of the 165, 58 were better practices, 55 were removing unused code, and 52 were readability.
  So rules 1 to 3, 5, 9 to 12 cover the largest group of what reviewers write.
- Source 10 found that defect comments mostly address small logic errors, and that reviewers rarely find deep problems.
  - 10:567 "review does not result in identifying defects as often"
  So the rulebook promises no defect hunt beyond what a reader sees, and it leaves out design fit and security (see "Left out").
- Source 10 says tools already cover the conventions and dead-code points.
  - 10:599 "identifying dead code already exist." (the sentence begins "Tools for enforcing team code conventions, checking for typos, and" on line 598)
  So rule 17 and the supplements leave to linters what a tool checks, and rule 11 keeps only the part a tool cannot.
- Source 11 says review at Google was introduced for readability and maintainability, and lists tests and consistency among the early benefits.
  - 11:308 "the foremost reason for introducing code" (the sentence goes on: "review at Google was to improve code understandability and maintainability")
  - 11:316 "checking the consistency of style and design;" (the list goes on to "ensuring adequate tests" and "improving security")
  So rules 13 to 15 and 17 stay in the core.
- Source 11 says automation should take formatting comments away from reviewers.
  - 11:582 "allow reviewers to focus on the understand" (the sentence goes on to "understandability and maintainability of changes, instead of getting distracted by trivial comments (e.g., about formatting)")
  - 11:596 "Analyzers with high “Not useful” click rates" are fixed or disabled, so a rule that fires wrongly is cut.
  So a rule here is kept only where a reader can decide it, and every supplement names the tool behind what it leaves out.

## Rule by rule: the core

"The author's choice" marks a number or line drawn where no source gives one.

1. **Names.**
   - 1:67 "A good name is long enough to fully communicate what the item is or does, without being so long that it becomes hard to read."
   - 6:342 "the further from its declaration that a name is used, the more descriptive the name must be."
   - 5:244 "Function names should say what they do"
   - Important for a false name: the author's choice. Linters check case only, as ESLint `camelcase` does (12).
2. **One name per concept.**
   - 5:48 "Use the same vocabulary for the same type of variable"
   - 5:1632 "no matter what you all choose, just be consistent."
3. **One job per function.**
   - 5:216 "Functions should do one thing"
   - 5:264 "When you have more than one level of abstraction your function is usually doing too much."
   - 4:100 "Function or class should do one ‘thing’."
   - 6:229 "There’s no rule “never have a function more than N lines long”"
   - A caller that only sequences named steps is not flagged: the review's finding 1; the author's choice. Important for a hidden effect: the author's choice.
4. **Parameter list shows the job.**
   - 5:433 "Don't use flags as function parameters"
   - 5:434 "Flags tell your user that this function does more than one thing."
   - 12 lists `max-params` ("Enforce a maximum number of parameters in function definitions"), so the number of parameters is a linter's check and the rule does not count them.
   - Same-typed parameters are the author's choice, drawn from the Kotlin guide (18:511) and generalised.
5. **One read.**
   - 1:41 "“Too complex” usually means “can’t be understood quickly by code readers.”"
   - 6:157 "Try to keep the normal code path at a minimal indentation"
   - 12 lists `max-depth`, `complexity`, and `no-else-return`; the rule keeps the judgement of whether the main path is easy to find.
6. **Problem in hand.**
   - 1:47 "Encourage developers to solve the problem they know"
   - 6:196 "Do not define interfaces before they are used"
7. **Failures reported or handled.**
   - 6:98 "Do not discard errors using _ variables."
   - 5:1562 "Don't ignore caught errors"
   - 5:1563 "Doing nothing with a caught error doesn't give you the ability to ever fix or react to said error."
   - 4:108 "Are errors handled gracefully and explicitly where necessary?"
   - 6:149 "Return values like nil, “”, 0, and -1 are fine when they are valid results for a function"
   - The sentinel rule follows 6:149 and the review's finding 2: a sentinel is fine where absence is an ordinary result; a failure with a cause is not.
   - 12 lists `no-empty` and `no-useless-catch`, which find only an empty block.
8. **Error message.**
   - 6:81 "Error strings should not be capitalized"
   - 6:330 "Assume that the person debugging your failing test is not you, and is not your team."
   - 12 lists `preserve-caught-error` ("Disallow losing originally caught error when re-throwing custom errors"), which covers keeping the cause in JavaScript only.
   - The three parts of a message (operation, input, cause) are the author's choice; the sources give the reader's need, not the parts.
9. **A comment states a fact.**
   - 1:72 "Usually comments are useful when they explain why some code exists, and should not be explaining what some code is doing."
   - 5:1772 "Don't have journal comments"
   - "Never explains an edit": the author's standing rules.
10. **Self-explanatory code.**
    - 1:74 "If the code isn’t clear enough to explain itself, then the code should be made simpler."
    - 1:75 "regular expressions and complex algorithms often benefit greatly from comments"
    - 4:117 "Are there extraneous comments?"
11. **No dead code.**
    - 8:121 "Getting rid of dead or obsolete code is one of the best ways to improve the overall code health of a codebase."
    - 5:1758 "Don't leave commented out code in your codebase"
    - 1:79 "Maybe there is a TODO that can be removed now"
    - 12 lists `no-unreachable`, `no-unused-vars`, and `no-warning-comments`, and has no rule for commented-out code or an unused public function; the rule keeps those.
12. **One copy.**
    - 5:320 "Remove duplicate code"
    - 8:23 "Duplicated code not only is a wasted effort"
    - 5:334 "Bad abstractions can be worse than duplicate code"
    - 9:310 "A little bit of duplication is OK in tests so long as that duplication makes the test simpler and clearer."
    - 12 has no rule for duplicate code.
13. **A test fails when behaviour breaks.**
    - 1:60 "Will the tests actually fail when the code is broken?"
    - 9:35 "make calls against its public API rather than its implementation details"
    - 9:106 "Interaction tests tend to be more brittle than state tests"
    - 7:30 "tests should focus on testing your code's public API"
    - Important for a test that cannot fail: the author's choice.
14. **A test is simple.**
    - 1:62 "Does each test make simple and useful assertions?"
    - 9:234 "Each test should cover only a single behavior"
    - 9:287 "stick to straight-line code over clever logic"
    - 6:330 "Tests should fail with helpful messages saying what was wrong, with what inputs, what was actually got, and what was expected."
    - 6:335 "you may want to write a table-driven test."
    - The review's finding 12: rule 14 allows a table of cases and asks for a message only where the test writes its own check, since a matcher prints both values.
15. **The change carries its tests.**
    - 1:54 "tests should be added in the same CL as the production code unless the CL is handling an emergency."
    - 3:152 "A CL that adds or changes logic should be accompanied by new or updated tests for the new behavior."
    - 4:120 "Tests should always be committed in the same PR as the code itself"
16. **One purpose per change.**
    - 3:139 "It’s usually best to do refactorings in a separate CL from feature changes or bug fixes."
    - 1:93 "The author of the CL should not include major style changes combined with other changes."
    - 8:94 "A code review should ideally be easy to digest and focus on a single issue"
    - 4:89 "Do all the changes logically fit in this PR, or are there unrelated changes?"
17. **Follow the code around it.**
    - 1:100 "What if the existing code is inconsistent with the style guide?"
    - 1:108 "If no other rule applies, the author should maintain consistency with the existing code."
    - 2:58 "On matters of style, the style guide is the absolute authority."
    - 2:58 "Any purely style point (whitespace, etc.) that is not in the style guide is a matter of personal preference."
    - A finding must quote the guide or a nearby line: the author's choice.
18. **Prose in code.**
    - Rests on the author's standing rules: her global `CLAUDE.md`, section "Always-on prose invariants" and "Working style" (British English, no em-dashes, an Oxford comma, plain words first, a coined term defined at first use). No published guide states them.
    - 1:71 "Did the developer write clear comments in understandable English?" is the nearest published point.
    - The review's finding 3 asked for this rule; it takes one slot of the 20.
19. **Test doubles.**
    - 9:124 "we tend to prefer the use of real objects in favor of mocked objects, as long as the real objects are fast and deterministic."
    - 6:193 "Do not define interfaces on the implementor side of an API “for mocking”"
    - Clean code JS (5:1340) pushes dependency injection; it does not speak against real objects, so the sources do not conflict on this rule.

## Rule by rule: TypeScript

Sources 13 (Google guide) and 14 (handbook).
The tool is typescript-eslint with Prettier or `gts`; the guide itself says a rule that can be an automatic check should be one.
- 13:2692 "If it’s possible to implement your rule as an automated check that is often a good sign."

1. **TS1 assertions and `!`.**
   - 13:1651 "you should not use type and non-nullability assertions without an obvious or explicit reason for doing so."
   - 13:1696 "Use type annotations (: Foo) instead of type assertions (as Foo) to specify the type of an object literal."
   - 13:1690 "you can perform a double assertion. This involves casting through unknown"
2. **TS2 `any`.**
   - 14:20 "Don’t use any as a type unless you are in the process of migrating a JavaScript project to TypeScript."
   - 14:36 "Using void is safer because it prevents you from accidentally using the return value"
   - 13:2294 "Consider not to use any."
   - Disagreement: the handbook says "Don’t"; the Google guide says "Consider not to" and allows a documented suppression. The rule follows the handbook and allows a stated reason.
3. **TS3 named callback.**
   - 13:1087 "Avoid passing a named callback to a higher-order function, unless you are sure of the stability of both functions’ call signatures."
4. **TS4 nullable alias.**
   - 13:2073 "Type aliases must not include |null or |undefined in a union type."
   - 13:2074 "Nullable aliases typically indicate that null values are being passed around through too many layers"
5. **TS5 overloads.**
   - 14:79 "Don’t put more general overloads before more specific overloads:"
   - 14:98 "Don’t write several overloads that differ only in trailing parameters:"
   - 14:132 "Don’t write overloads that differ by type in only one argument position:"
6. **TS6 getters.**
   - 13:907 "getters must not change observable state"
   - 13:928 "do not define “pass-through” accessors only for the purpose of hiding a property."
7. **TS7 exports.**
   - 13:382 "export let is not allowed."
   - 13:406 "Do not create container classes with static methods or properties for the sake of namespacing."
   - 13:375 "Only export symbols that are used outside of the module."
   - Left out: the ban on default exports (13:337), which the guide gives for uniformity, and which a lint plugin checks.
8. **TS8 generics.**
   - 14:17 "Don’t ever have a generic type which doesn’t use its type parameter."
   - 13:2408 "Avoid creating APIs that have return type only generics."
9. **TS9 bracket access.**
   - 13:892 "TypeScript code must not use obj['foo'] to bypass the visibility of a property."
10. **TS10 enums as booleans.**
    - 13:1301 "Values of enum types (including unions of enum types and other types) must not be converted to booleans"

## Rule by rule: Python

Sources 15 (PEP 8), 16 (PEP 257), and 17 (Google guide).
The tools are Ruff or pylint and flake8, Black, and a type checker.
The linter rule names in the supplement and below are from the author of this file's knowledge, not from the sources.

1. **PY1 `try` block.**
   - 15:847 "limit the try clause"
   - 17:352 "Minimize the amount of code in a try/except block."
   - 17:342 "Never use catch-all except: statements, or catch Exception or"
   - Disagreement: PEP 8 allows `except Exception:` for program errors (15:832), and Google forbids it except to re-raise or at an isolation point. The rule follows Google.
2. **PY2 defaults.**
   - 17:567 "Do not use mutable objects as default values in the function or method"
   - 17:659 "x = x or []"
   - PEP 8 is silent. A literal list default is found by pylint `W0102` and by Ruff `B006` where enabled; the other two cases are not.
3. **PY3 global state.**
   - 17:360 "Avoid mutable global state."
   - 17:1775 "All code at the top level will be executed when the module is imported."
4. **PY4 `assert`.**
   - 17:295 "Do not use assert statements in place of conditionals or validating"
   - 17:296 "A litmus test would be that the assert could be removed without breaking the code."
5. **PY5 truthiness.**
   - 15:772 "beware of writing if x when you really mean if x is not"
   - 17:633 "Always use if foo is None: (or is not None) to check for a None value."
   - 17:643 "When handling integers, implicit false may involve more risk than benefit"
6. **PY6 property.**
   - 15:721 "Avoid using properties for computationally expensive"
   - 17:609 "For example, using a property to simply both get and set an internal"
   - Tension: PEP 8 recommends a plain attribute first and a property when behaviour appears later; Google forbids a trivial property now. The rule agrees with both.
7. **PY7 resources.**
   - 15:863 "When a resource is local to a particular section of code, use a"
   - 17:1527 "The preferred way to manage files and similar resources is using the"
8. **PY8 comprehensions.**
   - 17:420 "Comprehensions are allowed, however multiple for clauses or filter expressions"
   - 17:421 "Optimize for readability, not conciseness."
9. **PY9 docstring.**
   - 17:1135 "A docstring should give enough information to write a call to the function"
   - 17:1123 "Docstrings that do not provide any new information should not be used."
   - 16:131 "The docstring for a function or method should summarize its behavior"
   - Disagreement: PEP 257 asks for the imperative mood (16:88) and Google allows either (17:1144); the rule takes no side, since a layout check is a tool's job.
10. **PY10 power features.**
    - 17:753 "Avoid these features."
    - 17:756 "custom metaclasses, access to bytecode, on-the-fly compilation, dynamic"

## Rule by rule: Kotlin

Sources 18 (Kotlin conventions) and 19 (Android guide).
Both are mostly formatting; source 19 says so: 19:38 "avoids giving advice that isn’t clearly enforceable (whether by human or tool)".
The idiom points are in source 18 only.
The tools are ktlint, detekt, and IDE inspections.

1. **KT1 property.**
   - 18:584 "Prefer a property over a function when the underlying algorithm:"
   - 18:586 "Is cheap to calculate (or cached on the first run)."
2. **KT2 named arguments.**
   - 18:511 "Use the named argument syntax when a method takes multiple parameters of the same primitive type, or for parameters of Boolean type"
3. **KT3 read-only collections.**
   - 18:484 "Always use immutable collection interfaces (Collection, List, Set, Map) to declare collections which are not mutated."
   - 18:89 "use the underscore prefix for the private property name"
4. **KT4 extensions.**
   - 18:589 "To minimize API pollution, restrict the visibility of extension functions as much as it makes sense."
   - 18:42 "Avoid creating files just to hold all extensions of some class."
5. **KT5 defaults.**
   - 18:494 "Prefer declaring functions with default parameter values to declaring overloaded functions."
6. **KT6 KDoc.**
   - 18:446 "Generally, avoid using @param and @return tags."
   - 19:586 "never appear with an empty description"
   - Disagreement: source 18 says avoid the tags and source 19 orders and allows them. The rule asks for prose first and forbids an empty tag, which both accept.
7. **KT7 `val`.**
   - 18:483 "Prefer using immutable data to mutable."
8. **KT8 higher-order functions.**
   - 18:550 "Prefer using higher-order functions (filter, map etc.) to loops."
   - 18:551 "understand the cost of the operations being performed in each case and keep performance considerations in mind."
9. **KT9 library API.**
   - 18:617 "Always explicitly specify member visibility"
   - 18:618 "Always explicitly specify function return types and property types"
   - 18:619 "Provide KDoc comments for all public members"
10. **KT10 platform types.**
    - 18:602 "A public function/method returning an expression of a platform type must declare its Kotlin type explicitly"

## Rule by rule: Julia

Sources 20 (manual style guide), 21 (BlueStyle), and 22 (performance tips).
The formatter is JuliaFormatter with BlueStyle; the names of its options are from the author of this file's knowledge, not from the sources.
Both style guides call themselves guidelines:
- 20:3 "None of these rules are absolute"
- 21:6 "these are guidelines and not rules"

1. **JL1 type stability.**
   - 22:350 "Thus, depending on the value of x, this function might return a value of either of two types."
   - 22:350 "This behavior is allowed, and may be desirable in some cases."
2. **JL2 field and container types.**
   - 22:146 "it is best to avoid parameterizing with abstract types where possible."
   - 22:235 "But since Function is an abstract type, every call to wrapper.f will require dynamic dispatch"
   - 20:60 "In this case Vector{Any}(undef, n) is better."
   - Disagreement: BlueStyle says to keep field types general at first (21:739); the performance tips say to avoid abstract fields (22:166). The rule follows the performance tips for fields and BlueStyle for function arguments (rule 5).
3. **JL3 type piracy.**
   - 20:146 "Type piracy can complicate reasoning about code, and may introduce incompatibilities that are hard to predict and diagnose."
   - 20:152 "this can change the behavior of unrelated code unexpectedly."
4. **JL4 globals.**
   - 20:8 "functions should take arguments, instead of operating directly on global variables (aside from constants like pi)."
   - 21:154 "Global variables should be avoided whenever possible."
   - 22:56 "The value of an untyped global variable might change at any point, possibly leading to a change of its type."
5. **JL5 argument types.**
   - 20:17 "don't declare an argument to be of type Int or Int32 if it really could be any integer, expressed with the abstract type Integer."
   - 21:692 "Annotations for function definitions should be as general as possible."
   - Disagreement inside source 20: 20:36 "This is better style because foo does not really accept numbers of all types; it really needs Int s." The rule uses the narrowest type the body needs.
6. **JL6 dispatch.**
   - 22:133 "This can be written more concisely and efficiently as:"
   - 22:136 "the compiler is quite efficient at optimizing away the dead branches"
   - 22:541 "Excess enthusiasm for values-as-parameters can easily waste enormous resources."
7. **JL7 `!` and argument order.**
   - 20:74 "functions mutating at least one of their arguments end in !."
   - 20:82 "Input being mutated."
8. **JL8 unsafe macros.**
   - 22:794 "Use @inbounds to eliminate array bounds checking within expressions. Be certain before doing this."
   - 22:796 "be very careful when asserting @simd as erroneously annotating a loop with dependent iterations may result in unexpected results."
   - 20:140 "Such a function should either check the operation to ensure it is safe, or have unsafe somewhere in its name to alert callers."
9. **JL9 names.**
   - 21:21 "Use upper camel-case convention for"
   - 20:77 "Function names should be written in snake case (minimum, count_zeros, escape_string)."
   - 20:72 "constants use all uppercase and underscores (LOAD_PATH, VERSION)."
10. **JL10 allocation.**
    - 22:597 "nested "dot calls" are fusing: they are combined at the syntax level into a single loop, without allocating temporary arrays."
    - 22:583 "array[1:5, :] creates a copy of that data"
    - 22:680 "Copying data is not always bad"

## Where the sources disagree

- Parameters: Microsoft flags more than three (4:102), Clean code JS wants two or fewer (5:177), and the Go guide gives no number. A linter checks the number, so rule 4 sets none.
- Function size: the Go guide refuses a line limit (6:229) and Google gives none. Rule 3 sets none.
- Comments: Clean code JS says comments are an apology (5:1725), SWE at Google says to comment liberally in implementations (8:102), and the Go guide wants a doc comment on every exported name (6:77). Rule 9 allows a fact the code cannot show, and rule 10 removes a restatement.
- Duplication: Clean code JS says avoid it and warns that a bad abstraction is worse (5:334); SWE at Google prefers a little duplication in tests (9:154). Rule 12 checks both ways and exempts tests.
- Name length: the Go guide wants short names for short scopes (6:341) and Clean code JS wants searchable names (5:60). Rule 1 scales the name to the distance from its declaration.
- Table tests: the Go guide recommends them (6:335) and SWE at Google forbids logic in tests (9:287). Rule 14 allows a table with one name per case and bans a loop that hides the failing case.
- Mocks: the Go guide and SWE at Google prefer real objects (6:193, 9:124) and Clean code JS pushes dependency injection (5:1340). Rule 19 follows the first two and still allows a double for what a test cannot run.
- Review scope: SWE at Google says not to propose alternatives from personal opinion (8:58). Rule 17 and the severity section turn that into "a taste point is not a finding".

## Left out of the core, and why

- Security, performance, concurrency, and privacy: sources 1 and 4 list them, but they need domain knowledge and are not decided by one read. A project that wants them adds rules of its own.
- Design fit ("does the change belong here"): the first point of source 1, and the one reviewers most often lack context for (10:520, "big-picture impact analysis requires contextual"). It needs the project's architecture.
- Change size: source 3 gives "100 lines is usually a reasonable size" and source 8 "about 200 lines". Both are sizes of a change, not a check from reading, so rule 16 sets none.
- Coverage: Clean code JS asks for 100 percent (5:1426); no other source does, and a tool measures it.
- Avoiding conditionals through polymorphism (5:652): no other source backs it, and rule 5 covers the readable form.
- Documentation of public names (6:77, 1:82): `doc-text.md` covers it.
- Commit and change descriptions (8:99, 4:88): not code.
- Review etiquette ("Nit:", positive tone, mentoring): sources 1, 2, and 4 give it for a human reviewer; a judge's report format sets its own.
- Go-only points (receiver names, `context` as a parameter, goroutine lifetimes, package names): not for a language-neutral core.

## Left out of the supplements, and why

- TypeScript: wrapper types, `@ts-ignore`, namespaces, `interface` against `type`, `const enum`, the `Array()` constructor, and callback return `any` are checked by typescript-eslint or the compiler (13, 14). Decorators, `#private` fields, and the ban on `public` come from Google's internal limits, which the guide names (13:6, "Google’s internal environment has different constraints"). Enum against union: neither source ranks them.
- Python: `type(x) ==`, an assigned lambda, `== None`, a bare `except`, and a `return` inside `finally` are checked by pycodestyle or pylint. Relative imports and importing a class are rules where PEP 8 and Google disagree (15:304 against 17:237), so no rule here takes a side. The sources say nothing on EAFP against LBYL.
- Kotlin: the sources are silent on `!!`, scope functions, `lateinit`, nullable `?.` chains, coroutines, `data class`, and sequences. Source 18 only points to another page for scope functions (18:614). The brief named `!!` and scope functions as examples; no rule is written because no fetched source states one. A source for them is open: the Kotlin documentation pages on null safety and scope functions. Formatting, wildcard imports, modifier order, trailing commas, file names, redundant syntax, and string templates are checked by ktlint, detekt, or the IDE.
- Julia: `return`, the keyword semicolon, `for x in`, trailing commas, line length, and indentation are JuliaFormatter options. The sources are silent on `missing`, on `Nothing` against an exception, on keyword against positional arguments, and on the loop-variable capture bug. Closure boxing (22:448) and the docstring template (21:813) are real points but did not make the ten.
