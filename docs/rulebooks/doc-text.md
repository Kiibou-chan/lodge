# Rules for documentation

Documentation here is text a project publishes for people to read.
It is a README, a tutorial, a how-to guide, a reference page, an explanation page, or a doc comment on a public name.
These rules are for whoever writes documentation and reads them first.
They are also for the judge that checks the documentation afterwards (see "Dispatch template" at the end).
The writer reads this file and the project's files, and writes only the documentation.
The judge's limits are under "How to judge".
Documentation is finished when each rule that applies to its kind passes.
Neither edits this file, since the author owns the rules.
Where a writer thinks a rule is wrong, the writer says so in the reply.
The judge uses the last line of its report.
In this file, "the reader" is the person who uses the documentation, and "the writer" is whoever wrote it.
In the rules, "the text" is the item being judged, of any kind.
"Page" means a README, tutorial, how-to guide, reference page, or explanation page.
Where each rule comes from: `SOURCES-doc-text.md`.

Not covered here:

- Page strings (labels, messages, and other text inside a user interface); another rulebook covers them.
- Instruction texts for models; `agent-text.md` covers them.

Severity:

- Important: a reader is misled or cannot use the text.
- Minor: everything else.

## Kinds of text

- **README**: the first file a reader opens in a project or folder.
- **Tutorial**: a lesson in which the reader learns by doing something with a result.
- **How-to guide**: steps that get one real task done for a reader who already knows the basics.
- **Reference page**: a description of the parts of a product, such as options, commands, and functions, for lookup.
- **Explanation page**: a discussion of a topic that gives the reader understanding, such as why a design is as it is.
- **Doc comment**: a comment written above a public name in code that a documentation tool turns into reference.

A page other than a README that holds more than one kind is judged as each kind it holds, and rule 2 applies to it.
A code sample inside any kind is judged by rules 7 to 9.
A release note or changelog is a time-stamped text and is exempt from rule 13.

| Rule | README | Tutorial | How-to guide | Reference page | Explanation page | Doc comment |
| --- | --- | --- | --- | --- | --- | --- |
| 1 Reader and prerequisites | yes | yes | yes | yes | yes | no |
| 2 One need per page | no | yes | yes | yes | yes | no |
| 3 Title | yes | yes | yes | yes | yes | no |
| 4 Say the point first | yes | yes | yes | yes | yes | yes |
| 5 README minimum | yes | no | no | no | no | no |
| 6 Procedures | yes | yes | yes | no | no | no |
| 7 Works as written | yes | yes | yes | yes | yes | yes |
| 8 Real, short samples | yes | yes | yes | yes | yes | yes |
| 9 Introduced samples | yes | yes | yes | yes | yes | yes |
| 10 Reference describes | no | no | no | yes | no | yes |
| 11 Doc comment | no | no | no | no | no | yes |
| 12 Explanation gives reasons | no | no | no | no | yes | no |
| 13 Present, not history | yes | yes | yes | yes | yes | yes |
| 14 One place per fact | yes | yes | yes | yes | yes | yes |
| 15 Links | yes | yes | yes | yes | yes | yes |
| 16 Names and terms | yes | yes | yes | yes | yes | yes |
| 17 Plain words | yes | yes | yes | yes | yes | yes |
| 18 Layout | yes | yes | yes | yes | yes | no |
| 19 House rules | yes | yes | yes | yes | yes | yes |

Rules 8 and 9 apply only where the text holds a code sample.
A rule marked "no" for a kind does not apply to it.

## Rules

Each bold title is the rule; the lines under it say how to decide.
The Pass and Fail lines under a rule are its examples.
A quoted example holds the words of an imagined text, so the line rule of rule 19 does not apply to it.
That line rule does apply to a text being judged.

1. **Name the reader and what they need.**
   The sentence of rule 4 comes first.
   The opening paragraph then says who the page is for, what they must already have or know, and what the page leaves out.
   A reader without a stated prerequisite fails at the step that needs it, and does not know why.
   A prerequisite that a later step relies on (a tool, a version, an account, a permission) appears before that step.
   - Pass: "This guide is for maintainers who deploy with Docker. You need Docker 24 or later and push access to the registry. It does not cover Kubernetes."
   - Fail: the page opens "Deploying is easy!", and step 3 runs `docker buildx` without saying the plugin must be installed.
   - Severity: Important where a prerequisite that a step relies on is never stated; Minor where only the audience sentence is missing.

2. **One need per page.**
   A page other than a README is a tutorial, a how-to guide, a reference page, or an explanation page, and it does not mix them.
   Steps belong in a tutorial or how-to guide, facts for lookup in a reference page, and reasons in an explanation page.
   Where a page needs something from another kind, it gives one sentence and a link.
   A tutorial picks one path and links to the options.
   A reader who came for steps cannot find them under a discussion, and a reader who came to look up a fact gets advice.
   - Pass: a how-to guide "Rotate the API key" has five steps and one line: "Keys expire after 90 days; see About key lifetimes."
   - Fail: the same how-to guide has three paragraphs on why keys expire between steps 2 and 3.
   - Severity: Important where the mixing hides the steps or the fact; Minor otherwise.

3. **The title says what the page does.**
   A page about a task has a title that starts with a verb in its base form, such as "Rotate the API key".
   A page about a concept has a noun phrase, such as "About key lifetimes".
   A title does not start with an "-ing" word, unless the word is a noun with no better form, such as "Billing" or "Pricing".
   No two pages share one title.
   A reader chooses a page by its title, so a title that names the wrong task or kind sends the reader to the wrong page.
   - Pass: "Configure retry limits" on a page of steps, and "Retry behaviour" on a page of facts.
   - Fail: "Application performance monitoring" on a page that tells the reader how to set it up.
   - Severity: Important where the title names a different task or kind from what the page holds; Minor for form only.

4. **Say the point first.**
   The first sentence of a page, and of each section, says what the thing is or does and why a reader would use it.
   Background and history come after.
   A reader scans first, and decides from the first screen whether to stay.
   - Pass: "`retry` runs a function again when it throws, up to a limit you set."
   - Fail: "Reliability is a core concern of modern distributed systems, and this section looks at it from several angles."
   - Severity: Important where the first screen never says what the project or page is; Minor otherwise.

5. **A README covers the minimum.**
   A README says what the project does and why.
   It shows one small example.
   It gives the install steps in a few lines, with a link for the details.
   It also says where to get help, how to contribute (or that contributions are not accepted), and the licence.
   A README in a folder says what the folder holds and which file to open first.
   A reader who cannot find what a project does, or how to install it, does not use it.
   - Pass: an opening line of what the project does, a five-line example, `npm install name`, links to the issue tracker and the licence.
   - Fail: a README of a project name and a link to a wiki that is not in the repository.
   - Severity: Important where what the project does, or how to install it, is missing; Minor for the other parts.

6. **A procedure is numbered, with one action per step.**
   Steps whose order matters form a numbered list, and each step is one action that starts with a verb in the imperative.
   A step says where to act before the action, and a condition comes before its instruction.
   A step with a goal states the goal first, and an optional step starts with "Optional:".
   A sequence of steps in a paragraph hides the order, and a step that holds two actions is skipped in part.
   - Pass: "1. In a terminal, go to the project folder." and "2. Run `npm test`."
   - Fail: "You will want to open a terminal, change to the folder, run the tests, and then check that they pass."
   - Severity: Important where the order or a required action is unclear from the text; Minor for form.

7. **Every instruction and name works as written.**
   Each command, path, flag, option, class, and function name in the text exists, with the same spelling and case, in the code the text describes.
   Where a failed step would go unnoticed, the step says what the reader should see afterwards.
   In a tutorial, each step ends in a visible result.
   The judge checks a name against the code where it can read the code, and lists the rest as unchecked.
   A reader copies a command exactly as written, and a wrong name wastes their time or breaks their work.
   - Pass: "Run `npm test`. The output ends with `12 passed`." where `package.json` has a `test` script.
   - Fail: "Run `npm run check`." where no `check` script exists.
   - Severity: Important.

8. **A code sample shows a real task, and is short.**
   A sample shows a task the reader has, in the smallest form that is complete enough to copy.
   It does not illustrate an obvious point or a contrived case, and a long sample belongs in a tutorial.
   A sample that handles an error shows the handling.
   A sample holds no secret, and a placeholder takes its place.
   A sample holds no insecure habit that the reader would copy.
   A reader copies a sample exactly as written, including its habits.
   - Pass:
     ```ts
     const user = await getUser(id);
     if (user === undefined) throw new Error(`No user ${id}`);
     ```
   - Fail: `const name = (await getUser(id))!.name;` in a sample about reading a name, since it teaches the reader to ignore a missing user.
   - Severity: Important where the sample is wrong, holds a secret, or teaches an unsafe habit; Minor where it is only longer than it needs to be.

9. **A code sample is introduced, and its placeholders and gaps are marked.**
   A sentence before the sample says what it shows.
   Each placeholder is named by what it holds, in capitals with underscores, such as `API_KEY`, and is explained where it first appears.
   Code left out is marked by a comment in the language of the sample, not by dots.
   Where the sample prints something, the text shows the output.
   A reader cannot tell a value to replace from a value to keep, so an unexplained placeholder is copied literally.
   - Pass: "Replace `API_KEY` with the key from the settings page." under `curl -H "x-key: API_KEY" url`.
   - Fail: `curl -H "x-key: xxx" url` with no word about `xxx`.
   - Severity: Important where the reader cannot tell what to replace; Minor otherwise.

10. **Reference describes, and is complete for what it lists.**
    A reference page states facts, with no instruction and no opinion, and links to a how-to guide or explanation page for those.
    It lists every item of the kind it covers (every option, parameter, and error) in one pattern, in the order of the product.
    Where it covers only part, it says so at the top.
    A reader who finds an item missing concludes that it does not exist.
    - Pass: an option table of all eight options, each with type, default, and effect.
    - Fail: a table of five of the eight options without a note, or one entry that holds a paragraph of advice.
    - Severity: Important where an item is missing without a note; Minor where only the form varies.

11. **A doc comment says what the name and signature do not.**
    A doc comment on a public name opens with what it does, in the present tense.
    It does not repeat the name or start with "This function".
    It gives the meaning and default of each parameter and what is returned.
    It says which errors occur, or which value comes back instead, and when.
    A deprecation names its replacement.
    A doc comment also follows rule 13.
    A public name whose name and type say all of this needs no comment and is not flagged.
    Where the project's documentation tool requires a comment on every public name, one short line is enough.
    - Pass: `/** Returns the user with this ID, or undefined if none exists. Throws AuthError if the caller may not read users. */`
    - Fail: `/** Gets the user. Changed in 2.0 to be async. */`
    - Severity: Important where behaviour that can surprise (an error, an empty return, a side effect, a unit, a default) is missing or wrong; Minor where the comment only restates the name.

12. **An explanation gives reasons.**
    An explanation page states why: the reason for a design, a constraint that shaped it, and an alternative with the reason it was not chosen.
    It covers one topic, and links to a how-to guide or reference page for steps and option lists.
    A page that only restates the reference gives the reader nothing new to understand.
    - Pass: "The client retries three times because the server rate limit resets every second; a longer wait was rejected because it blocked the user."
    - Fail: "The client retries. The retry limit is 3. The delay is 1 s."
    - Severity: Minor.

13. **Documentation states the present, not the history.**
    The text describes the current code.
    In a statement about what the product does or supports, it avoids "new", "now", "currently", "soon", "latest", "no longer", and "yet".
    A time word is allowed where it orders the steps of a procedure or marks a change of state after a step.
    Two examples are "Now run `npm test`" and "The VM goes offline soon after you send the command".
    "New" and "latest" are allowed where the text gives the version number.
    A statement tied to a version gives that version, and "Since 3.2" is allowed where it describes the current behaviour.
    Text that describes an edit, such as "Changed in 2.0 to be async", is history and is not allowed.
    Text that describes behaviour the code no longer has is wrong.
    A reader who finds wrong documentation trusts all of it less, and such text is worse than none.
    - Pass: "The emulator supports these filters:" and "Since 3.2, `--fast` skips the check."
    - Fail: "The emulator now supports these filters." and a page for a command that was removed.
    - Severity: Important where a statement is false for the current code; Minor for a time word.

14. **Each fact lives in one place.**
    Replace a passage of more than three lines that repeats another page or the code with a link.
    A longer copy is too long to keep matching its source.
    The text does not write its own guide to something documented elsewhere.
    A repeat is allowed where the reader would otherwise have to leave to continue, such as a one-line definition or a step restated under troubleshooting.
    Two copies of one fact come to disagree once one is edited.
    - Pass: "To install the CLI, follow Install the command-line tool."
    - Fail: the same eight install lines in the README, the how-to guide, and the FAQ.
    - Severity: Important where two copies already disagree; Minor otherwise.

15. **A link says where it leads.**
    Link text is the title of the page or a short description of it, not "here", "this page", or a bare URL.
    Each link target exists and is the most relevant page or heading.
    A page links to one target once.
    A second link is allowed to a section of another page, on a very long page, or from two sections that are each an entry point.
    A definition, or two or three steps, is given on the page and not left to a link.
    A reader who skims sees only the links, and a link to a missing page ends the task.
    - Pass: "For more information, see Retry behaviour."
    - Fail: "Click here for more." and a link whose target file is not in the repository.
    - Severity: Important where a target is missing or wrong; Minor for vague link text.

16. **One name per thing; terms and abbreviations are defined.**
    A thing keeps one name through the text, the same as in the code or interface.
    A term the project coined, or an abbreviation not in general use, is explained or spelled out where it first appears.
    A heading spells a term out and does not use an abbreviation.
    A code name is in code font and is not made plural or possessive: "`POST` request", not "POSTs".
    A reader who meets two names takes them for two things.
    - Pass: "A job is one scheduled run. Each job has a run ID." and "the `ADDRESS` constant".
    - Fail: "task" in one section and "job" in the next for the same thing, and "ADDRESS's value".
    - Severity: Important where two names for one thing could be read as two things; Minor otherwise.

17. **Plain words, short sentences.**
    A sentence has at most 25 words; a code span, a number, and a hyphenated word count as one.
    A long sentence puts its subject far from its verb.
    A heading, a list item, and code are not sentences of the text.
    The text uses plain verbs ("use", not "utilise"), and replaces an idiom or metaphor with the literal word.
    It cuts filler such as "simply", "just", "easy", or "please note", and uses no exclamation mark.
    It addresses the reader as "you" and gives an instruction in the imperative.
    A reader whose first language is not English, or a translation tool, reads a figure of speech literally.
    - Pass: "Run `npm test` to check the build."
    - Fail: "Simply fire up the test suite and you should be good to go!"
    - Severity: Minor; Important where an idiom or "simply" hides a hard step, or where a long sentence can be read in two ways.

18. **The layout helps a reader scan.**
    Headings describe their section, run in order with no level skipped, and use one capitalisation style throughout.
    A sequence is a numbered list, a set is a bulleted list, and items with properties are a table.
    A list does not hold a single item.
    List items have the same grammatical form.
    A paragraph runs at most seven sentences where the source has one sentence per line.
    Otherwise it runs about seven rendered lines, since long blocks are hard to scan.
    A page with more than four `##` sections has a table of contents.
    A reader looks for the part they need and skips the rest.
    - Pass: a page with one `#` title, `##` sections, and a table of options.
    - Fail: a `#` title followed by a `###` section, and a list of options written as one paragraph.
    - Severity: Minor.

19. **The author's house rules.**
    The text uses British English spelling and the Oxford comma, and a Markdown or LaTeX file has one sentence per line.
    It has no em-dashes; commas or separate sentences take their place.
    Plain words come first (rule 17), and a coined term is defined where it first appears (rule 16).
    A comment inside a code sample follows rules 9 and 10 of `code-rules.md`, and a doc comment follows rule 11.
    Where the project is public, the text holds no personal path, machine name, or secret; a placeholder takes its place.
    Where the project has its own writing rules (its `CLAUDE.md` or equivalent), those win over any rule of this file that they contradict.
    - Pass: "The colour is set in `theme.json`, which lives in `$HOME/.config/tool/`."
    - Fail: "The color, size and weight are set in `/home/alice/tool/theme.json`."
    - Severity: Minor; Important for a secret or a personal path in a public project.

## Dispatch template

A session that wants documentation judged starts a subagent with a message like this, filled in:

> Read `<path>/doc-text.md` and follow the section "How to judge" below it.
> Project: `<path>`; its writing rules: `<path or section>`.
> Texts: `<paths, or file and line ranges>`.
> Report file: `<path>`.

The dispatch names the texts, the project, and the report file.
It does not state or hint at the result its writer hopes for.

### How to judge

You are a judge: a subagent that checks documentation against the rules in `doc-text.md`.
Your report goes to the session that started you, which uses it to fix the texts.
The message that started you is your dispatch.

#### What you may do

- Read `doc-text.md`, the texts your dispatch names, the project's writing rules, and the files the texts point to, including the code they describe.
- Run read-only commands such as `grep`, `wc`, and `ls`.
- Write only the report file; you do not edit the texts.

#### Steps

1. Read `doc-text.md` in full.
2. Decide each text's kind from the list under "Kinds of text"; the table says which rules apply.
3. Apply each rule that applies, section by section, and quote the words you judge.
4. Cite one rule per finding, the most specific one.
   The most specific rule is the one whose title names the defect.
   For example, "The emulator now supports these filters" in a doc comment is a finding of rule 13, not of rule 11 or 17.
   Where one passage breaks two rules in two different ways, write two findings.
5. Report nothing that no rule covers.
   Put it in the "rule is wrong" line (step 9).
6. For rule 7, check each name, path, and command against the code where you can read it; otherwise mark it unchecked.
7. For rule 19, read the project's writing rules that your dispatch names, or those in the project's `CLAUDE.md`; where there are none, mark rule 19 unchecked.
8. Judge a text as the reader receives it, with included files and rendered lists together.
9. The author decided the rules, so you apply them as written.
   Where you think a rule is wrong, or a defect fits no rule, add one line saying so at the end of the report.

#### What you return

1. Write each finding to the report file as you find it, so nothing is lost if you stop.
2. One line per finding, in this form:
   `- [ID] Important|Minor · file:line · rule number · what is wrong · a fix`
   The ID is `F1`, `F2`, and so on.
   Quote the words in "what is wrong".
   The fix is the replacement text, or what to add or remove.
   For a finding about a whole page, use line 1.
3. Where the texts break no rule, write `No findings.`
4. List each text, and each rule you could not apply to it, as unchecked; never count it as clean.
5. Where a text fits no kind, or a rule is unclear for it, report the words in question as unclear rather than guess.
6. If your dispatch names no report file, or you cannot write it, put the findings in your reply and say so first.
7. Your reply gives the number of findings, the number of unchecked items, and the report's path.
