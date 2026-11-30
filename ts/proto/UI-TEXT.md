# Rules for text in the interface

Every string the interface shows is judged against these rules before the author sees it (the author, 2026-11-30: "run each string you display in the gui through a judge with rules for how to write good UI text for good UX").
The rules are the agent's; the judge is a subagent that reads this file and the strings, and reports each finding with its file, line, rule, and a rewrite.

## What a string is

Anything a person reads on the page: labels, button text, headings, placeholders, tooltips (`title`), `aria-label`, empty states, status lines, errors, and the text the prototype's server makes up for its sessions.
Not judged: seeded project content (the made-up people's messages and records), IDs, and code comments.

## Rules

1. **Say what it is in the reader's words.**
   No name from the code, the server, or the build (`desk`, `seed`, `item`, `payload`, an operation's name).
   A term the reader has not met is explained once where it first shows, or replaced.
2. **One name per thing.**
   The same thing has the same word on every page: a place's name, a state, a kind of record.
   Two things never share a word.
3. **A button says what happens when it is pressed.**
   A verb, or a verb and its object ("Create the plan", "Resolve"); never "OK", "Yes", "Submit", or "Click here".
   The button that undoes or declines says what stays as it is ("Not now", "Keep it").
4. **Short, and front-loaded.**
   The word that tells this string from its neighbours comes first.
   A label is a few words; a line of help is one sentence; nothing repeats what the heading above already says.
5. **A state is a fact, in the present.**
   "Waiting for your answer", "3 not confirmed"; not "It seems that…", not a past narration of how it got there.
   A count names what it counts.
6. **An error says what did not happen and what the reader can do.**
   No blame, no apology, no "Oops", no bare error code; the server's own message may follow after a colon.
7. **An empty state says what will be here and how it starts.**
   One or two sentences; no joke.
8. **Plain register.**
   No exclamation marks, no "please", no "simply" or "just", no first person for the software ("I", "we"), no idiom or metaphor.
   A session or agent is "it" or named by its role, never "the AI".
9. **Sentence case.**
   Only the first word and proper names are capitalised; the look may set a label in capitals by CSS, the string is still sentence case.
   A full sentence ends with a full stop; a label, a button, a heading, and a list item that is not a sentence do not.
10. **Placeholders are not labels.**
    A field has a label or an `aria-label`; the placeholder may say what to write, and ends with an ellipsis only where gloss's fields do ("Reply…").
11. **Keys are named as they are printed** ("Enter", "Esc", "Shift"), and a key hint follows the thing it acts on.
12. **A tooltip adds, and never carries what is needed.**
    What a control does is readable without hovering; an icon-only control has an `aria-label` and a tooltip with the same words.
13. **Numbers and time.**
    Digits for counts, singular and plural both right ("1 record", "2 records"), ages as the page's `Age` part writes them, dates as `2026-11-30` or the locale's long form.
14. **The house rules of this repository.**
    British English, no em-dashes, the Oxford comma, and no ID shown where a title can stand.
15. **What is made up says so.**
    A prototype's stand-in says once, where it shows, that it is one.

## Rules taken from published guidance

Read on 2026-11-30: Microsoft's style and voice tips and its Windows writing style, the Nielsen Norman Group on error messages and on empty states, and the GOV.UK writing guidelines.
Apple's and Google's guides and Atlassian's did not load, so nothing here rests on them.

16. **Start with the verb.**
    "You can" and "There is" are cut where the sentence stands without them (Microsoft, GOV.UK).
17. **Short, common words.**
    "About", not "approximately"; "help", not "assist"; no noun made from a verb where the verb does the work (GOV.UK).
    A sentence over 25 words is split.
18. **Contractions only where natural, and no negative ones.**
    "Can't" and "don't" are easy to misread, so "cannot" and "do not" (GOV.UK; Microsoft allows the others).
19. **Errors never use "invalid", "illegal", or "incorrect"**, are never generic ("An error occurred"), and keep what the reader wrote so that it can be corrected (Nielsen Norman Group).
    An error stands beside what caused it.
20. **Nothing says "empty" while it is still loading** (Nielsen Norman Group).
    An empty state offers the action that fills it, named with a verb.
21. **A question and its buttons answer each other**: the buttons read as replies to the line above them (Microsoft).
22. **A link says where it leads.**
    No "click here" or "more", and two links with the same words lead to the same place (GOV.UK).
23. **An abbreviation is spelt out where it first shows**, or not used.

Where the sources disagree: Microsoft encourages contractions and GOV.UK bans the negative ones, and rule 18 follows GOV.UK.
Microsoft allows "we" for the publisher; rule 8 allows no first person at all, since lodge has no publisher speaking.
