# Where the rules for documentation come from

The rules are in `doc-text.md`; this file is for whoever changes them, not for the judge.
The brief asked for them on 2026-12-05.
Each rule rests on the pages listed under it below, or on the author's standing rules.

## Pages read

The author fetched each page as plain text on 2026-12-05 (the files `/tmp/dt/1.txt` to `/tmp/dt/32.txt`, numbered in the order of the table).
Each page was read in the text file, not in a browser.
"Read" gives the lines of the plain-text file that were read, because some pages were cut short.

| No. | Short name | URL | Read |
| --- | --- | --- | --- |
| 1 | Google highlights | https://developers.google.com/style/highlights | All |
| 2 | Google tone | https://developers.google.com/style/tone | All |
| 3 | Google person | https://developers.google.com/style/person | All |
| 4 | Google code in text | https://developers.google.com/style/code-in-text | All |
| 5 | Google code samples | https://developers.google.com/style/code-samples | All |
| 6 | Google API comments | https://developers.google.com/style/api-reference-comments | All |
| 7 | Google link text | https://developers.google.com/style/link-text | Lines 1 to 175 of 305 |
| 8 | Google headings | https://developers.google.com/style/headings | Lines 1 to 205 of 213 |
| 9 | Google procedures | https://developers.google.com/style/procedures | Lines 1 to 195 of 284 |
| 10 | Google lists | https://developers.google.com/style/lists | Lines 1 to 265 of 298 |
| 11 | Google abbreviations | https://developers.google.com/style/abbreviations | Lines 1 to 165 of 178 |
| 12 | Google timeless | https://developers.google.com/style/timeless-documentation | All |
| 13 | Google placeholders | https://developers.google.com/style/placeholders | Lines 1 to 145 of 249 |
| 14 | Diátaxis home | https://diataxis.fr/ | All |
| 15 | Diátaxis tutorials | https://diataxis.fr/tutorials/ | All |
| 16 | Diátaxis how-to guides | https://diataxis.fr/how-to-guides/ | All |
| 17 | Diátaxis reference | https://diataxis.fr/reference/ | All |
| 18 | Diátaxis explanation | https://diataxis.fr/explanation/ | All |
| 19 | Write the Docs principles | https://www.writethedocs.org/guide/writing/docs-principles/ | All |
| 20 | Write the Docs docs as code | https://www.writethedocs.org/guide/docs-as-code/ | All |
| 21 | Write the Docs beginner's guide | https://www.writethedocs.org/guide/writing/beginners-guide-to-docs/ | All |
| 22 | Microsoft welcome | https://learn.microsoft.com/en-us/style-guide/welcome/ | All |
| 23 | Microsoft brand voice | https://learn.microsoft.com/en-us/style-guide/brand-voice-above-all-simple-human | All |
| 24 | Microsoft scannable content | https://learn.microsoft.com/en-us/style-guide/scannable-content/ | All |
| 25 | Microsoft step-by-step | https://learn.microsoft.com/en-us/style-guide/procedures-instructions/writing-step-by-step-instructions | All |
| 26 | Microsoft code examples | https://learn.microsoft.com/en-us/style-guide/developer-content/code-examples | All |
| 27 | Microsoft developer content | https://learn.microsoft.com/en-us/style-guide/developer-content/ | All |
| 28 | Microsoft global communications | https://learn.microsoft.com/en-us/style-guide/global-communications/ | All |
| 29 | Microsoft simple words | https://learn.microsoft.com/en-us/style-guide/word-choice/use-simple-words-concise-sentences | All |
| 30 | Google docguide best practices | https://google.github.io/styleguide/docguide/best_practices.html | All |
| 31 | Google docguide philosophy | https://google.github.io/styleguide/docguide/philosophy.html | All |
| 32 | Rust API guidelines | https://rust-lang.github.io/api-guidelines/documentation.html | All |

No page failed to load.
The unread parts are pages 7, 8, 9, 10, 11, and 13, past the lines given.
No rule rests on those parts.
Pages 22 and 28 hold little more than a contents list; they are listed because they set the scope of the Microsoft guide.

Two pages added to the brief's list, with the reason:

- Google docguide best practices and philosophy (30, 31): they say how a project's own documentation, its README and doc comments, is kept alive.
  The brief's four sources cover style and structure, and not that.
- Rust API guidelines, documentation chapter (32): it is the one page here on doc comments for public names, with sections for errors, panics, and safety.

Where the brief names a source as a whole, the pages read are these:

- Google developer documentation style guide: pages 1 to 13.
- Microsoft Writing Style Guide: pages 22 to 29.
- Diátaxis: pages 14 to 18.
- Write the Docs guide: pages 19 to 21.

The author's standing rules are those named in the brief: British English, no em-dashes, Oxford comma, one sentence per line in Markdown, plain words first with a coined term defined at first use, a code comment states a fact and never explains an edit, and self-explanatory code gets no comment.

## Rule by rule

"The agent's choice" marks a number or line drawn where no page gives one.

| Rule | Rests on |
| --- | --- |
| 1 Reader and prerequisites | Page 3: say who "you" is, with an audience sentence near the start. Page 27: skip basic knowledge the audience has. Page 16: a how-to guide assumes a competent user. Page 21: know which audience you write for. Prerequisites placed before the step that needs them: the agent's choice, from page 19 (content ordered so prerequisites come first). "Leaves out": page 19, say up front when coverage is partial. |
| 2 One need per page | Page 14: four distinct needs, four forms. Page 15: ignore options, minimise explanation. Page 16: no digression, explanation, or teaching. Page 17: describe and only describe, and link. Page 18: keep explanation bounded and keep steps out. |
| 3 Title | Page 8: task headings start with a bare infinitive, concept headings are noun phrases, avoid an "-ing" opener "when possible" and allow "Billing" and "Pricing", unique h1. Page 16: titles that say exactly what the guide shows. Page 18: "About" before an explanation title. |
| 4 Say the point first | Page 23: start with the key takeaway. Page 24: put first things first. Page 6: first sentence of a class says what it is for. Page 21: clearly state what the project does and why. Page 19: skimmable, concepts early in paragraphs and list items. |
| 5 README minimum | Page 21: what the project solves, a small example, installation in a couple of lines, support, contribution, licence, and the README template. Page 30: a README says what the directory holds and which files to read first. |
| 6 Procedure | Page 9: introductions, one action per step, where before the action, goal before the action, "Optional:", sub-steps. Page 25: numbered list, imperative verbs, where to act first, separate step for each instruction. Page 16: the fundamental structure is a sequence. Page 1: numbered lists for sequences. Condition before instruction: page 1. |
| 7 Works as written | Page 26: always compile and test, show expected output. Page 15: every step yields a result, a narrative of the expected, aspire to perfect reliability. Page 6: spelling of a name in documentation matches the code. Page 32: example code is copied verbatim. Page 19: incorrect documentation is worse than missing documentation. Judge reads the code where it can: the agent's choice. |
| 8 Real, short samples | Page 26: concise examples of key tasks, nothing obvious or contrived, complicated ones in tutorials, secure code, show exception handling only when intrinsic. Page 32: an example shows why, not only how, and does not use `unwrap`. Page 19: examples for common cases, not for everything. The TypeScript pass and fail samples: the agent's choice. |
| 9 Introduced samples | Page 5: introduce a sample with a sentence, mark omissions with a comment, not an ellipsis. Page 13: placeholders are named by what they hold, in capitals with underscores, and explained at first use; avoid a bare "x". Page 26: introduction describes the scenario, show expected output. |
| 10 Reference | Page 17: describe and only describe, standard patterns, structure mirrors the product, examples. Page 19: complete means every item of what it covers, or state that coverage is partial. Page 6: every public member documented. |
| 11 Doc comment | Page 6: first sentence states the purpose with information not deducible from the name and signature, no repetition of the class name, no "this class", present tense, parameters, return values, exceptions, deprecation names the replacement. Page 32: errors, panics, and safety sections. Page 30: method documentation is the contract, "why" belongs in inline comments. "Needs no comment where name and type say all": the author's standing rules (self-explanatory code gets no comment), set against page 6 (every public item) and resolved here by page 6's own test, information not deducible from the name. "A comment never says what was changed": the author's standing rules. |
| 12 Explanation | Page 18: explain why, give context, alternatives and opinions, stay bounded, no instruction. |
| 13 Present, not history | Page 12 (lines 30 to 60): timeless documentation, the list of words to avoid when describing product features and capabilities, a version reference where "new" is needed, release notes and procedural content exempt ("soon" is allowed in a procedure to show a change of state after a step). Extending that allowance to "now" when it orders steps: the agent's choice, since the page names only "soon". Page 19: current, and version-agnostic where possible. Page 30: update docs with code, delete dead docs. "An edit is history", and "Since X" passing while "Changed in X" fails: the author's standing rules. |
| 14 One place per fact | Page 30: duplication is evil, link instead of writing a guide. Page 19: unique sources, and ARID (accept some repetition). Page 7: provide context on the page instead of linking, and avoid duplicate links. Three lines: the agent's choice, carried over from `agent-text.md` rule 5. Where pages 19 and 30 differ in strictness, the rule allows a short repeat and bans a long one. |
| 15 Links | Page 7: descriptive link text, no "click here", no URL as text, choose links selectively, avoid duplicate links, give context on the page. Page 19: hyperlinks surround words that describe the link. Target exists: the agent's choice, since a missing target is a defect of the same kind as a wrong name (rule 7). |
| 16 Names and terms | Page 29: one term consistently for one concept. Page 11: spell out at first use, avoid unfamiliar abbreviations, a term in a heading may be spelled out in the first paragraph. Page 4: code font, and do not inflect code names. Page 8: limit abbreviations in headings. Page 27: skip basics the audience knows. The author's standing rules: coined term defined at first use, terms spelled out in headings. |
| 17 Plain words | Page 29: simple verbs, one word for two or three, one clear meaning, omit adverbs. Page 2: avoid figurative language, "simply", "easy", "please note", exclamation marks. Page 28: readers worldwide, translation. Page 3: "you" and the imperative. Page 23: short everyday words. 25 words: the agent's choice, carried over from `agent-text.md` rule 17. |
| 18 Layout | Page 8: sentence case, heading hierarchy, no skipped level, no empty heading. Page 10: numbered list for sequence, bullets for sets, no list of one, parallel items. Page 24: lists and tables for scanning, paragraphs of three to seven lines (rendered), a table of contents in "a longer document". Page 19: skimmable. Page 1: description lists and tables. Seven sentences for a source with one sentence per line, and "more than four `##` sections" as the table-of-contents threshold: the agent's choice, since page 24 gives no number for either. |
| 19 House rules | The author's standing rules. Where the project is public: `agent-text.md` rule 19. Pages 1, 2, and 8 give American spelling and sentence case; British spelling is the author's, and sentence case is kept only as a consistency rule in rule 18. Page 1 and the Google guide agree with the Oxford comma. Comments inside code samples: `code-rules.md` rules 9 and 10 hold the one copy of that rule, and doc comments are rule 11 here. |

## Where the sources disagree

- Repetition: page 30 says duplication is evil, while page 19 accepts some repetition (ARID). Rule 14 bans repeats of more than three lines and allows a short one where the reader would otherwise leave.
- Documented items: page 6 wants every public item documented, while the author wants no comment on self-explanatory code. Rule 11 documents what the name and signature do not say.
- Person: page 15 uses "we" in a tutorial ("In this tutorial we will"), while page 3 says to write "you" and not "we". Rule 17 follows page 3.
- Spelling and case: pages 1 and 8 use American spelling; the author uses British. Rule 19 follows the author.
- Examples: page 19 says that too many examples hurt skimming, while page 32 asks for an example on every public item "within reason". Rule 8 asks for few, real examples, and does not require one per item.

## Not covered by any page read

- The number 25 words, the number three lines, the seven-sentence paragraph, and the four-section contents threshold: all four are the agent's choice, the third being page 24's seven rendered lines carried to one-sentence-per-line sources.
- A judge reading the code to check names (rule 7) is the agent's choice; no page says how to check documentation.
