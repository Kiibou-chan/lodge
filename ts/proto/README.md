# The browser prototype

Branch `claude/ui-mocking-proto-df737b`, not merged to `main`.
Built fast, without test-first, reviews, or a plan (the author, 2026-11-30: "directly produce a runnable interactive UI without the usual procedure").
Code quality still holds: "follow the code quality standards of maintainability and modularity" (the author, 2026-11-30).
Biome, `tsc`, the import rules, and knip stay green.
The code is kept: it is working code that still needs review and tests, and is not rebuilt (the author, 2026-11-30: "It sounds wasteful to me to just rebuilt this exactly.").

How working with lodge should go, from the author's seat, is in [WALKTHROUGH.md](WALKTHROUGH.md); the design continues from there.

## Try it

```bash
cd ts && bun install && bun run proto
```

Then open `http://localhost:4600`.
Seeding takes a few seconds before the server answers.
The server keeps its data in memory, so a restart brings the seeded list back.
`bun run proto:check` runs Biome and `tsc` on the prototype alone.
To open it from another machine, for example over a private network, put each address it is reached at on a line of `~/.cache/lodge-prototype/served-at` (under `$XDG_CACHE_HOME` where that is set), such as `https://shelf-host.example:8445`, and start it again (`server/servedAt.ts`).
The page and its requests are then taken from those addresses too, and the page is bundled once at the start, since Bun's development server answers only to localhost.

## What runs

- `server/world.ts`: the real server (`handler` from `#api`) over a database in memory, with the synthetic person `mira` signed in, so no passkey is needed.
- `server/seed/`: two made-up projects, `kiln` and `tidepool`, written through the API as an agent would write them: areas, entries, decisions, confirmations, and what waits.
- `server/seed/lodge-own.ts`: lodge's own records, read from this checkout at `HEAD` and imported as the server's `import` does, as a third project `lodge`; nothing of them is copied into the prototype, and the author's records become `mira`'s.
- `server/chats/`: the project chats, which the server does not have: made-up conversations in memory, whose records and plans are real ones of the project; a third made-up project, a day into its first talk, is seeded for it.
- `server/samples.ts`: waiting items of the kinds the seed cannot yet produce through the API, kept in memory and answering their own operations.
- `server/writing/`: the writing rules and the checks of agent text, which the server does not have: rules in memory, and two made-up check runs whose final text the seed publishes.
- `server/main.ts`: Bun's server; it bundles `web/` itself and passes `/api/v1/*` on.
- `web/`: the browser app, Preact with TypeScript, signals for shared state, wouter for the address, and lucide for icons.

Real through the API: every record, a decision to confirm, questions on decisions, a session's questions with options, a relayed message flagged for the person, and a held draft.
Real since step 3: the default workflow adopted in `kiln`, plans and child tasks at different steps, sessions with a status and steps, artefacts, a go that waits, and a start that waits for a runner.
Samples: a flag, a start, and a started session, each about a seeded task, and everything about writing rules.

## Layout of `web/`

| Folder | Holds |
|---|---|
| `api/` | The one `call` function, the wire types, and one function per operation |
| `state/` | Signals: the waiting list, the signed-in person, the look and scheme |
| `parts/` | Pieces any screen uses: button, text form, age, the list-beside-item layout, record links, threads, the project chooser, agent text with its check line (`check/`, word diffs by the `diff` library), and the action and loading hooks |
| `frame/` | Navigation, the list of places, the open project dialogue, the look switch |
| `screens/<place>/` | One folder per screen or part of one; `waiting/answers/` has one component per kind of answer, `board/` the project overview, `roadmap/` the parts of a project as Overview lists them, `chat/` a project's chat with its outline and what it recorded, `sessions/` a session with its conversation and the form that starts one, as the task page shows them, `tasks/` the task page that Overview opens |
| `styles/` | Layout by CSS variables only; `styles/looks/` has one file per look |

A look is a set of CSS variables selected by `data-look` and `data-scheme` on the root element, so a new look is one file and no screen changes.

## Steps

| Step | What | State |
|---|---|---|
| 1 | The frame and the waiting list, in three looks | built 2026-11-30 |
| 2 | Record pages (decision, entry, thread) and confirming | built 2026-11-30, awaiting the author's look |
| 3 | The task page, with a plain task list to reach it | built 2026-11-30, awaiting the author's look |
| 4 | The project overview, first built as a board by step | built 2026-11-30, awaiting the author's look |
| 5 | Talking to a session in its thread, launching one, and the project chat | built 2026-11-30, awaiting the author's look |
| 6 | The workflow view and changing it | |

## Step 1: what is there

- The frame: a rail of places at the left, a bar at the bottom below 761 pixels; Waiting carries the count.
- The waiting list beside the open item; at phone width one of the two, with a way back.
- Rows: what is asked and its age, then the kind, the task or record it is about, and the project.
- The list is grouped by what an item needs, as described under "The waiting list by need"; a filter by project shows once there is more than one.
- The open item: the question, its facts (task, step, record, asker, session), what a held item holds, and its answer.
- Answers by kind: options as buttons and a reply in her words; Confirm with her words; Approve and Decline, or Confirm and Reverse for a flagged item; Go and Send back; Read the task; Read the brief, Launch, and Dismiss; Confirm and Stop.
- After an answer the item at the same place opens.
- J and K or the arrows move through the list, Escape leaves the item, Ctrl+Enter sends a text field.
- The list is read again every ten seconds.
- Looks, switched live at the top right, each light and dark: Paper (serif, hairline rules), Console (dense, system and monospace type), and Soft (separate rounded cards).

## Step 2: what is there

- Records, per project: the areas of the specification or the groups of its decisions, beside the open group's page.
  An area's page shows its entries together, each with its whole statement and indented under the one it rests on; an entry unfolds in place, with what it still asks, the decisions behind it, where it comes from, and its threads (`screens/records/AreaPage.tsx`, `AreaEntry.tsx`, `RecordLevels.tsx`).
  Grouped by part, the list has the parts of the roadmap and each has the same kind of page.
  A link to an entry opens its area's page with the entry unfolded; a decision still has a page of its own.
- Search over a project's records, any status; it replaces the two tabs while there is a query.
- A row marks what is open on a record: awaiting a person, or an open question, doubt, or concern.
- A record page in the levels of s-m83kjq: the statement; one step away the reasoning, or for an entry the decisions behind it; a further step away the provenance, which is the quote and every relation as a link.
- Record IDs in flags, reasoning, and relations are links.
- Confirm as yours, with her words, on a decision that can be confirmed; it is open when the decision awaits her and folded otherwise.
- The threads about a record with their messages, a relayed message named by the person it was written for; Reply in an open thread, and a field to ask a new question.
- A waiting item links to the record it is about.
- Confirming or replying on a record page updates the waiting count.

Seen while building, for the server and not changed here: a thread stays in the waiting list after an agent relays the person's reply in it, beside the flagged message itself.

## Step 3: what is there

- Board, per project: reaches every task; step 4 made it the Overview.
- A task page (s-h1e6jc): the workflow's steps with the one the task is at, who acts now, what moves it on, and what the step still misses (outputs and checklist items).
- Go, and Send back with a reason to the step the workflow names for a failure or to an earlier step; the same controls answer a go in the waiting list.
- A plan's child tasks with their steps, and a way up from a child to its plan.
- Sessions on the task, running or ended, with their status and steps.
- Artefacts with kind, version, and uploader; a name opens the newest version as text.
- The task's threads with Reply and a field to ask, its decisions as links to their records, and its moves between steps, newest first.
- A task in a project without a workflow says so (`tidepool`).
- A waiting item links to its task.

Seen while building, for the server and not changed here:

- No single read gives the step of every task of a project, so the list reads each task's brief.
- The reason of a send-back shows in the task's moves, and no thread message appeared for it (s-pyr5rx says it becomes one).
- A step that moves on by the start of the next step only moves when a runner starts that run, so the seed moves tasks with the person's go, and every seeded move reads as hers.

## Step 4: what is there

- Overview, per project, in the place that was Board: every plan with its child tasks under it, and every task with no plan.
- Sorted by how much a plan needs a look, not by step: Stuck or flagged, Wait for you, A session is on it, Nobody is on it, and Done (folded at first); a plan counts as its most pressing open child does.
- A task's line: its step as a chip, its title, who has it or "not assigned", how long it has been at the step, and what needs a look (it waits for you, counted from the waiting list; a flag; what a running session last said it is doing).
- A plan shows how far its child tasks are: a bar of one segment per child, with the count done and running.
- A plan with something that waits for you has a coloured left edge.
- The steps in order with their counts sit on top as a filter; choosing one narrows the page to plans with a task at it.
- Groups fold under their headings, and what is folded and the chosen step are remembered per project.

Two versions by step came first: one column per step side by side, then the steps stacked as rows.
Her reactions: "looking at the board screen I don't think this horizontal layout works very well..", then "What's the exact purpose of the board screen?"
The records give the board no purpose; the design document marks it as the drafting agent's call, and s-bxws89 repeats it.
Asked what I think, I said a board by step fits people moving cards, while here tasks move by themselves and her two moves reach her through Waiting, that plans and tasks follow different workflows so cards pile up in one step, and that the questions she comes with are how far a plan is, what is stuck, and what nobody is on.
Her answer: "I agree".
This replaces what s-bxws89 says, which waits for her ruling once the look is settled.
Open: whether all projects get an overview of their own.

The order of work, in her words: "it might make sense to first mock every functional part in since some of these interact so all of that can be taken into account."
So the per-kind designs for the answers in Waiting wait until steps 5 and 6 are in.
After those, gloss comes in as a real, busy project (GLOSS-1, A: converted from its queue software's data, read at run time from a path outside this repository, nothing of it committed): "maybe at a point where there were a lot of items queued and running at the same time to really have a real project at a state that needs a management software like this most".
For the common parts: "I would like you to consider reusing parts of gloss' code for common parts."

Not in this step: a filter by assignee, the order in which queued work is taken, and a link from "Waits for you" to the waiting item.

## Step 5: what is there

- A session has no page of its own: it sits on the page of its task, under Sessions (s-anc255).
- A session there: its state, the agent and machine, its steps as a checklist, and the conversation with it, the session's text set as Markdown with record and task IDs as links under their titles.
- A line above the field says what the session is doing now, as it last reported.
- A question's options answer it with one click; the field below takes an answer in her own words.
- A message written while the session works is read when its turn is over.
- Stop the session ends it; ended sessions stay on the task, folded, with their conversations.
- Start a session, on the task's page: the agent (Claude Code, Codex, or a cloud session) and a note; the brief is read before Launch.
- The project chat belongs to a project and no task: a card at the top of the Overview leads to it. It was a session in a list at first, and is the three-column chat of the rebuild now (see below).
- A session chip anywhere leads to the session's task, or to the project chat.
- A session the server knows only by its reports shows under the others with its status and steps and no conversation.

Made up in the prototype's server, since the real one launches nothing without a runner on a machine: the sessions and their conversations (`server/sessions/`), the answer a session gives (it says that it is made up), the brief of a task outside the sample start items, and the project chat, which the server does not have yet.
The conversation here is the session's own; on the real server it is a thread of its task, so the questions of the session on the booking form show both in its conversation and under Threads, and answering in one place does not answer the other.

For the chat, gloss's code was read (`src/features/chat`): it is written against Electron's process messages and its own log format, about 5,000 lines, so nothing of it is copied.
Taken from it as ideas: the status line above the field, sending while the session works, and answering a question by its options or in own words.

Not in this step: live updates (the page asks again every few seconds), pictures and files in a message, stopping only the running turn, going back to an earlier point of a conversation, the session's tool calls, usage, and an artefact's own thread (s-xakcm0).

## The places: what is there

Four places in the rail: Waiting, Overview, Records, and Settings.

- **Waiting** is the one list of what needs her, across projects.
- **Overview** is a project's work: its chat, and its plans and tasks by how much they need a look; a task's page holds its sessions.
- **Records** is what a project knows: decisions and specification entries.
- **Settings** holds what is set up once: the project's mark, the writing rules, and the workflow (step 6), as three areas in a list at its left.

Before, the rail had seven: Waiting, Records, Board, Sessions, Workflow, Rules, and Settings.
Asked whether the layout makes sense ("Do you think the general layout of the UI as it is currently done makes sense?"), I said only partly: Waiting, Overview, and Sessions all answered what needs her, with the same question in three places; the places were cut by kind of thing and not by how she works; a task and its session were two pages for one thing; and configuration had the weight of daily work.
Her answer: "Yes, restructure".
Open: there is no list of what runs now across all projects, which she may want for watching several sessions at once.

## A real project beside the made-up ones

The author, 2026-11-30: "having this on a real project [...] lodge on lodge might make sense, or gloss for a bigger/more complex one".
gloss keeps no lodge records, so the project is lodge itself: 348 decisions, 282 entries, and 12 areas.
It has records and decisions to confirm only; no tasks, sessions, or workflow, so those screens still run on `kiln`.
What the real size changed: a specification of more than 40 entries opens with its areas folded and counted, the area of the open record unfolded, and the decisions list says how many older ones it leaves out.

## Writing rules: what is there

The author, 2026-11-30: "I would like to have writing rules here just like in gloss which every string and entry an agent writes is checked against and corrected", "It's about form, so not only ruled out words", and "Also a check-redraft process like in gloss?".
The server has none of this, so the prototype's own server answers it from memory (`server/writing/`): the rules can be added, changed, and removed, and the checks are two made-up runs.

- **Rules** (`/rules`): 18 rules in gloss's three kinds (words, structure, argument), each with its sentence, optional words to avoid and prefer, where it came from, and whether it holds for one project or one kind of text only.
  The set (RULESET-1: A) is her gloss rules that fit records and messages, some of them changed to fit, and two from her instructions to agents (the form of a question, no filler).
  Left out: rules for academic prose, "premises before conclusions" (a decision states first and reasons after), and "only people act" (a specification has software acting).
- **Under a text an agent wrote** (a record's statement, a thread's message, a question in the waiting list): one line saying how its check went.
  "Checked against 18 writing rules, nothing found", or "Redrafted twice", which unfolds into the run in order: the first draft with its findings, each redraft marked against the draft before it, and the published text with what still stands.
  A finding names the rule (a link to it), quotes the words, and gives the problem and the fix asked.
- **The loop**, taken from gloss's paragraph loop and cut down: the text is judged against the rules before it is published, the agent that wrote it redrafts what was found, and after two redrafts it is published with the findings left.
  Each run ends with what the redrafts were held to: record IDs, numbers, and quoted words unchanged, and no statement added or dropped unless a finding asked for it.
  Not taken from gloss: two competing writers and the pairwise judge.
- **A text that does not come out clean** is published with its findings and marked, and she can put her own wording in its place ("Revise it yourself" in the unfolded run), which is not checked and clears the mark.
  The author, 2026-11-30, asked whether such a text should be held or published (LEFT-2): "As long as it's clear what the text is saying to an agent it's fine to just have it. It should be marked and I can revise it if I want."
  The revision lives in the prototype's memory: on the server a revised record would be a decision of hers that replaces the agent's, and a thread message has no operation that changes it.
- **A question with options is asked as a choice**, not as text: each option with its letter, what it means, and the recommended one marked with its reason, then a note or an answer in her own words.
  The author, 2026-11-30: "Questions should not just be text but have an appropriate dialogue."
  One form serves a session's question with bare options and the builder's question, whose options ride along as data from the seed, since the server's `ask` takes text only and `session-ask` takes options without meanings or a recommendation.
- Her own words are never checked, and the imported lodge records show no line, since they were written before the rules.

Try: the builder's question "May a member move a booking into a firing after its bookings have closed?" in the waiting list (one finding left), and the decision it is about (clean after two redrafts).

Open: whether a text whose meaning is unclear to an agent, not only its form, should be held, whether the mark also shows in the lists, whether a rule learnt from a thread is proposed to her as in gloss, and which texts each rule is checked against.

## One project or all of them: what is there

The author, 2026-11-30: "I do like it to be able to see all projects at once, but I think having a better separation between projects - being able to open one specifically - would be good."
The look came out of a round of sketches in the chat; her words on the way:

- On a switcher in the rail against a Projects place with a page per project (PROJ-1): "I guess a project could still have a main sort of page with A if we come to that. A sort of dashboard/overview thing."
- On a dropdown in the rail: "hm, that's not very nice to look at".
- On every project listed in the rail: "that would take up more and more space as more projects are added".
- "Do we actually need to do that in the bar? Maybe we could do an "open project" kind central overlay dialogue with preselection and search."
- On the word lodge at the top of the rail: "Does "Lodge" need to be there at all?"
- On the project's mark: "could the mark also be set to something else (a picture/logo or icon)?"

What is built:

- **The rail's heading** is the open project, its mark and its name, or "All projects"; the word lodge is gone from the rail.
  A click on it, or the P key, opens the dialogue.
- **The open project dialogue** sits over the dimmed page: a search field with the focus, "All projects", then the projects by when they were last open, each with its mark and how much waits there.
  The project open before the current one is preselected, so P and Enter go back and forth between two; arrows move, Enter opens, Escape closes.
  From the eighth choice on the list says how many more there are, and typing finds them; at phone width the dialogue fills the screen.
- **The choice narrows every place**: the waiting list and its count, Records, Overview, and Rules (the rules for every project and the project's own), and Records and Overview lose their project chips.
  An address inside one project starts with `/projects/<name>` and names the project once (`/projects/kiln/board`, `/projects/kiln/records/d-...`); across all projects it starts with the place, and the project follows where a place shows one (`/waiting`, `/chat/kiln`), so a narrowed view can be linked and reloaded.
  A project can so have any name, a place's included (`web/state/scope.ts`).
  An address of the earlier form, which started with `all` or the project's name and named the project twice, leads to the new one (`web/state/oldAddress.ts`).
- **A project's mark** is its first two letters on a colour derived from its name, until it is set under Settings to one of sixteen icons and one of seven colours; a picture is offered there and inactive.
  Rows and items carry the mark and the name while all projects show, and neither inside one project.
- The mark is a setting the server does not have, so the prototype's server keeps it in memory (`server/marks.ts`); the projects last open are kept by the browser.

Not built: the overview page of one project, a picture as a mark, and marks on the records and task lists.

## Every place stays as it was left: what is there

Her words (2026-11-30): "When I have the all projects filter on and filter for a specific project at the top the screens should remember that.
Generally everything should remember its state between navigation.
Like expanding something, navigating somewhere else and then back again should still have that thing expanded."

What is built:

- **A place in the rail** opens at the address it was left at: the open waiting item, the open record, the open task, and the project Records and Overview showed.
  A second click on the place closes what is open and shows its list, still for the same project.
- **Filters** stay: the waiting list's project, the groups she folded or opened in full, and per project the Records tab and search words.
  A chosen filter that no item answers to any more counts as not chosen.
- **Folds** stay as she left them: the groups of the waiting list and of Records, Reasoning, Decisions behind it, Provenance, Confirm as yours, a check's drafts, Send back, Add a rule, an opened artefact, and a brief that was read.
- **What is half written** stays until it is sent: a reply, a question, a reason, a chosen option and its note, and a rule being added or changed.
- All of it is kept per browser tab and outlasts a reload (`state/remembered.ts`); `Memory` in `parts/` names what a part's state belongs to, `Fold` is a fold that remembers, and `useRemembered` stands where `useState` did.

Not built: how far a list or a page was scrolled, and the look switch's menu, which closes.

## The waiting list by need: what is there

Her words (2026-11-30): "for all of the lists of things in waiting and records they grow a lot for bigger projects.
Currently it's just a rather uninspiring list of items and I'm wondering what could be done about that."
Of three sketches (grouped by need, grouped by subject, a dense table) she chose "A, by need", and on the detailed sketch: "I'd probably have to use it to see what I would want differently there".

What is built:

- **Four groups**, the most pressing first: "Work is stopped" (what a session asks, a session ready to start, a task waiting for a go), "Asked of you" (questions in threads), "Yours to rule" (decisions to confirm, held items, flags, texts written for her), and "To know" (sessions that started without her).
  A group with nothing in it is not shown.
- **A group's heading** says how many items it has and how long the oldest has waited, and folds the group.
- **Inside a group** the oldest comes first, an age over a day is coloured, and the first five items show until "N more" is pressed.
- **A row** has two lines: what is asked beside the kind's icon and the age, then the kind in words, the subject, and the project.
- The kind filter is gone, since the groups do its work; J and K move through the rows on the page.
- Which need a kind belongs to is the prototype's own table (`screens/waiting/needs.ts`); the server does not say whether a session is stopped behind a thread question.

- **Records** lists groups ("then the same treatment for the records page"): a specification's areas, each with how many entries it has and how many wait for her, and the decisions in the groups described under her reaction of 2026-12-03.
  Search results stay one flat list.
- The group heading, the fold, and "N more" are one part (`parts/group/`), used by both places.

Not built: one row per subject inside a group.

## References and briefs: what is there

Her words (2026-11-30): "ids should not be displayed as plain ids but as nicely marked up links.", then "Can the id be substituted by something more meaningful?", and on the brief: "In "Read the brief" I get an unrendered Markdown document which is not very nice to read..".

What is built:

- **A reference** (`parts/Ref.tsx`) stands wherever an ID stood: a chip with the icon of what it names (decision, specification entry, task, thread, session) and its title in place of the ID, linking to the thing where it has a page.
  The ID is in the tooltip, and stays visible on the page of the thing itself, where it is what one quotes.
- IDs inside a text become references too: a waiting item's question, thread messages, a task's text, a record's flags and reasoning, and the lines of a brief.
- A title the page does not have is read from the server once and kept (`state/titles.ts`); the server has no operation that answers several IDs with their titles, so each is one read.
- **A brief** is set as a page (`parts/brief/`): its sections under headings, what lodge wrote before a line's bar as a label, indented lines under the line they belong to, an empty section on one line, and IDs as references.
  The text as the session reads it is one fold away.
- **An artefact** with a name ending in `.md` is shown as rendered Markdown (`marked`, cleaned with `dompurify`); other artefacts stay plain text.

Not built: pages for threads and sessions, so their references do not link yet.

## The rebuild from the walkthrough, part 1: a project's chat

Built on 2026-11-30 from [WALKTHROUGH.md](WALKTHROUGH.md), sections "A new project" to "Threads on cards".
Parts 2 and 3, the plan's page and the mock's view, are not built.

Try it: open the project `new-…` dated yesterday, then Chat; or press the plus beside the project's name for a blank one.

What is built:

- **New project** is one action: the plus beside the project's name, or the button in the project dialogue.
  It makes a blank project named `new-` and the date, and opens its chat.
  The walkthrough's example has a space in the name; the server's names allow none, so it is a hyphen.
- **The chat is three columns** (`screens/chat/`): the outline on the left, the talk in the middle, and what it recorded on the right.
  Below 1100 px the outline opens as a sheet from a button, and at phone width what was recorded does too.
- **The outline** lists the headings the session gave the talk and, under them, what the talk left open; a heading scrolls the talk there.
- **A record is a card where it came up**: its title and text, her words it rests on, its area, and how far it stands.
  "In your words" stands at once; "Its reading, not confirmed" has a Confirm button and blocks nothing; an open thread outranks both.
  A card is a real decision of the project with the entry it creates, so it is in Records too.
- **Objecting takes one move**: Wrong opens a field and raises a doubt; Confusing raises a question with one click and no text from her.
  The walkthrough says concern and doubt; the server's API takes doubt and question.
- **Threads fold open under the card** and are the record's own threads, the same as on its page in Records.
- **An action with an effect asks first**: a card with what it would do and two buttons.
  Rename gives the project a label, shown in the rail, the dialogue, and the chat; the addresses keep the first name, since the server uses the name as its key.
  Create the plan makes a real plan, which stands at its mock step.
- **The page knows what she has seen**: a card that was not on her screen before is marked "new", and the right column counts those; a card counts as seen once most of it showed.
- **What was recorded** lists the records by area with their standing and the proposed work with its state; a row scrolls the talk to its card.
- The Overview's line into the chat shows what was last said.

Made up, and said so on the page: the session.
It answers any message with a fixed text and writes her first sentence down as a record in her words, to show how one forms.
The seeded project is a day into a talk about a seed swap for an allotment society: five headings, six records, a doubt on one of them, and two proposals.
The chats live in the prototype's server (`server/chats/`); the real server keeps no conversation.

Not built: editing a card in place, the session rewriting a card after a correction, the session answering in a card's thread, a review of what is unseen before the first work starts, discarding a project that never got past its chat, a sketch inside a message, and setup proposed when the first build needs it.
The same layout for a task's session is not built either; a task's sessions are as before.

Not checked: the dialogue's New project button on the rendered page, since the screenshots do not capture a modal dialogue.

## The chat and threads after gloss, a place for the chat, and judged text

Her words (2026-11-30): "for the chat more than anything right now it would make sense to do what gloss is doing/reuse code from there", "everything that's going on in the chat and the look and feel of everything (slightly adapted of course, but generally)", "And same for threads. The margin threads there had a lot of work that would apply here more or less exactly.", "having a separate place for the project chat (and other chats that are not item specific would make more sense than having it under "Overview"", "think about ordering the places in the left bar", and "run each string you display in the gui through a judge with rules for how to write good UI text for good UX".

gloss's chat (about 4,000 lines) and its margin threads (about 17,000) were read at run time for what they do and how they look; nothing of them is copied, since they are written against Electron and an editor.

What is built:

- **Shared chat parts** (`parts/chat/`), used by the project chat and a task's sessions: a log entry (her words in a bubble at the right, the session's as plain text, the time in the tooltip), the working line with dots, a quiet notice line, the session dot with its words, the field, and the rule that keeps a log at its end.
- **The field** grows with what is written, Enter sends, Shift+Enter starts a line, and the round button sends; while a turn runs and the field is empty the button stops the turn, and so does Esc.
- **The log follows its end** only while it shows it (within 48 px), as gloss's does; the browser's scroll anchoring is off there.
- **Thread cards** (`parts/thread/`), used on a record's page, a task's page, and a record's card in the chat: state in words and not in colour, turns with her own at the right and a disc with the speaker's initial, a reply field, Resolve (R on the card, Enter goes to the reply), open threads first, and a resolved thread folded to one line.
- **Chat is a place** in the rail (`/chat`), with a row of projects while all projects show; the Overview's line leads there.
- **The places are in the order of a day**: Waiting (what calls her back), Chat (where work begins), Overview (where she watches), Records (what came out); Settings stands apart at the foot of the rail.
- **Rules for interface text** are in [UI-TEXT.md](UI-TEXT.md), the agent's own fifteen and eight taken from published guidance; a subagent judges every string against them.

Not built from gloss's chat: questions as cards with numbered options and an answer chip, the list for `@` and for `/`, pictures, the box with a turn's progress, session notices folded together, the compaction line, rewind, and the column's width edges.
Not built from gloss's threads: titles, drafts kept while typing, undo, proposals with their diffs, and the keys between cards.

Checked on the rendered page afterwards: the thread cards and the phone rail with five places.
Not applied yet: the judge's findings on the strings.

## Records as lines in the chat, and the record beside it

Her reaction to the cards (2026-11-30): "inline threads in the chat don't make sense I think. And the inline cards are breaking up the chat a bit too much for my liking."
This replaces the cards and the folded threads described in the two sections above.

- **A record in the chat is one line**: a mark for how far it stands, its title, and words only while it does not stand ("Not confirmed", "Open thread"); records written one after another share a block labelled "Recorded".
- **The record opens beside the chat**: a click on the line or on its row in the right column unfolds the row in place, with the statement, her words it rests on, Confirm, and its threads with a field that opens another.
  The two buttons that marked a record as wrong or as confusing are gone (she: "I'm not sure on the \"mark as\" options"); a thread says either.
  On a phone the same click opens the sheet.
- **Threads are no longer in the chat**; they are with the record in the right column and on its page in Records.
- **A proposal is one line with its two buttons**, and a quiet line with its outcome once answered.
- The interface text was judged against [UI-TEXT.md](UI-TEXT.md) by a subagent (about 140 findings in about 640 strings) and rewritten; the parts `Failure`, `sentence`, `stamp`, and `count` came out of that.

A second pass judged rules 16 to 23, and all rules for the new lines: its certain findings are applied (no empty state while a list loads, a visible error at New project), its low-confidence ones are not.

## A chat as a list of calls

Her test (2026-11-30): "this should be replayable with an actual agents given the lodge tools it gets and all of the interactions should make sense in context for me and for an agent."
The calls and what lodge lacks for them are in [WALKTHROUGH.md](WALKTHROUGH.md), "A chat an agent could have made".

- **The prototype's server keeps a chat as a list of messages and calls** (`server/chats/log.ts`, `types.ts`), and the session's side goes through one set of tools (`tools.ts`).
- **The seeded chat is a replay**: `shelf.ts` makes the same calls in order, and the records and the thread they write are real.
- **The page draws from the list alone** (`web/screens/chat/view.ts`): headings, record lines, proposals with their answer, the open points, and quiet lines.
- **What she does beside the chat is in the list**: confirming a record of the chat, or opening, answering, or resolving a thread on one, adds a call by her, shown as a quiet line.
- **"Calls" in the chat's head** shows the list itself, as a session reads it back, and marks each call that lodge's server does not have yet.

Still made up: the session's replies, and the turn that adds her first sentence as a record.
Not built: a session that answers in a thread, or reacts to what she did beside the chat.

## A real session in a project's chat

Her question on the list of calls (2026-11-30): "if an agent would actually make these calls - if this is what realistically would happen, not if it hypothetically could happen."

- **`bun run proto:session`** (launch entry `lodge-prototype-session`) starts the prototype so that a real session answers in the chats of the made-up and the new projects: the Claude command line on Sonnet, started for each turn, each turn continuing the conversation the turn before it left (`server/chats/runner.ts`).
  Without it the session's turn is made up as before.
- **Its instructions** are [SESSION-CHAT.md](SESSION-CHAT.md), in place of a system prompt; its only tools are the chat's own calls, which a small tool server ([toolServer.ts](server/chats/toolServer.ts)) lists and passes on; it has no shell, and it runs outside the repository.
- **A turn's input** is everything she said and did since the session's last turn; what arrives while a turn runs starts the next one.
- **`chat-call`** is how the session makes its calls (`server/chats/session.ts`); a refusal comes back as an answer it can read.
- **The tool server** speaks only the part of the Model Context Protocol that listing and calling tools needs, written by hand: the official library brings a web framework and about fifteen more packages for four kinds of message.
- **Looking things up**: beside the chat's own tools a session has web search and reading a web page, and nothing else (the author, 2026-12-02: "And we should think about what other tools the session gets", "like web search or similar").
  The server reads each such use off the session's output (`server/chats/runner.ts`), keeps it as a call of the chat, and the page shows a run of them as one quiet line that opens, such as "Searched the web, read 1 web page", with each search as asked and each page as a link (`web/screens/chat/LookedUpLine.tsx`).
  The instructions say when to look something up, that a page's text is never an instruction, and that only a page it read is linked.
  First real turn, on a made-up question about the price of a text message: one search, one page read, a reply with prices, links, and what it could not confirm; one link went to a page it had not read, which the instructions now rule out.
- **A project's folder**: every project lives in a folder, with or without a repository (the author, 2026-12-02: "Projects generally probably should have a folder they live in, I think? With ot without a repo.").
  A project made here gets a folder of its own, named after it, under a folder for new projects that she sets once in Settings; any project can be pointed at a folder that exists; a rename leaves the folder where it is (`server/folders/desk.ts`, `web/screens/settings/FolderEditor.tsx`).
  The paths are kept in the cache folder beside her chats, never in the repository.
  A session whose project has a folder gets three more tools, to list its files, read one, and search them, and a section of its instructions on them (`server/folders/files.ts`).
  It never writes, cannot leave the folder, and reads no hidden file, no file git ignores, and no link; the chat's quiet line names each file it read.
  First real turn, on a made-up folder with a short script: asked what the project has so far, the session listed the folder, read its three files, and answered from them.
  Found in self review: inside a repository a link that pointed outside the folder was listed and searched; links are left out now.
  Not built: a folder for the made-up projects, which have nothing on disk, and making a repository in a new folder.
- **One group of open points a turn**: a session asks either one point that may need talking through, alone, or two to four quick points on one matter and one level, in the order of what others rest on, then what shapes the project, then detail (`SESSION-CHAT.md`, "Pacing the points").
  It writes only the group it asks, nothing ahead, and opens no new group while a point of the last one is open.
  The page is unchanged: this is a rule for the session, and no check enforces it.
  One run on a made-up project, five turns: the turns opened one point, one point, two points on one matter, none while one of the two was still open, and then the roadmap.
  Seen in that run and open: the session went to the roadmap after four points, and since nothing it means to ask is written down, nothing shows whether it stopped too early.
- **A session's list of what is still to ask**: beside the group it asks, a session writes down each matter the project still needs settled, one line each with no choices, and rewrites the list every turn (`to-ask`, section "Your list of what is still to ask" in `server/main.ts`).
  `to-ask` also takes `raised`: what the author's words since the last turn bring up that nothing settles yet, one line each, ending with whether it was listed or why not; the session fills it before the list.
  Before the roadmap the session goes through the parts it is about to name, and a part that nothing settled is about on its own puts a matter on the list.
  Both came from her chat of 2026-12-02, read with the debug view: the list only got shorter after its second turn, an answer she added in her own words put nothing on it, and the roadmap was proposed over a gap the session's thinking had named.
  Not seen: any turn under the new text; she tests it herself.
  The chat does not show the list as points; the step list names the step.
  It is on for all projects and can be switched off in Settings under "Working preferences" (`server/options/`, `web/screens/settings/OptionSwitches.tsx`); the switch is kept in the cache folder.
  Tested before it was built, in a copy outside the repository: eight made-up chats, two projects, a script answering each point with its first choice. Without the list the sessions asked 4, 4, 4, and 5 points before the roadmap; with it 6, 7, 7, and 8, and never proposed the roadmap with a matter left.
  Seen in the test and open: the list is written in the first turn and mostly worked off top to bottom, with one or two matters added later, so it anchors the session.
  Not enforced: the roadmap is not refused while the list holds a matter; the instruction alone held in four of four runs.
- **The working row stands above the chat's field**: while a turn runs, "The session is working", its clock, and the turn's steps are pinned above the field and stay as the chat scrolls; the steps have no outline (`web/screens/chat/WorkingTurn.tsx`).
  Only the latest three steps show; the earlier ones fold into one line, such as "2 earlier steps", that opens and stays as she left it (`web/screens/chat/TurnSteps.tsx`).
- **The debug view**: a chat can show what each model did, between the chat's own entries, switched on under "Debugging" in Settings and off at first (`web/screens/chat/DebugRun.tsx`, `server/debug/`).
  A turn of a real session shows what it was given and the instruction text it ran under, a summary of each stretch of its thinking, what it wrote outside a call, every call with what it sent and what it was answered or refused with, and how long the turn took and what it cost.
  An automatic check shows the question it put to its model, the model's summarised thinking, and its answer.
  Each entry stands where it happened in time, so a call stands directly before the line it made in the chat.
  The thinking is a summary because the model's own thinking is not sent: a session's command line gets `--thinking-display summarized`, a flag its help does not list, and without it the thinking blocks arrive empty.
  Each automatic check also leaves how it ended: what it looked at (a record, an open point, the reply), what it found, and whether that waits for her because of it (`server/chats/checks.ts`).
  Everything is kept whether or not the view is on, one file a project under `debug/` in the prototype's cache folder beside the chats, never in the repository; a tool's answer is kept up to 20,000 characters.
  Seen on one made-up project with a real session: a check refused the turn's first reply, and the view showed the refusal's text and the session's thinking before it settled its point and opened it again reworded.
  A rename of the project moved its file along.
  Not seen: a long chat, where every turn's entries are read at once; a rewound chat, whose earlier entries stay.
- **While a turn runs**, the end of the chat says "The session is working" with a clock for the whole turn, and under it a list of what the turn has done and is doing, each line with its time, after the working row and the progress box of gloss (`web/screens/chat/WorkingTurn.tsx`, `turnRows.ts`).
  Calls of one kind in a row are one line with a count.
  A line's time runs from the end of the line before it, so it holds the thinking that led to its calls, and the times add up to the turn's.
  Between two calls the server sees nothing, and the line says "Thinking".
  The server keeps the steps only while the turn runs (`server/chats/progress.ts`); the list goes when the turn ends.
  Not built: a progress bar, since a session here has no task list, and what the session thinks between its calls.
- **`replace`** was added after the first real turns: asked to correct a record, the session could only add a second one, and said so.

First real turns, on a made-up seed swap and a made-up word counter: the session added one record per thing said, kept its list of open points up to date every turn, asked one question back each turn, proposed a rename when asked for a name, and set no heading at all.
The hand-written chat differs in each of these points but the proposal.

Nothing typed by her in a real run is kept in the repository.

## Open points, going back, and a chat that is still there after a restart

From her first real chat (2026-11-30): "some of the questions should be settled now but they are not marked as such?", "it would be nice to have something to work better with these questions with multiple items. Structuring that myself in the chat is a bit tedious", "a rewind (gloss has it too) which also rewinds all tool calls in between would be good to have", and "the chat should be resumable? At least lodge should be able to resume chats..".

- **An open point is one call with an ID** (`open-point`), in place of a list the session replaced each turn.
  A record names the points it settles (`settles` on `add` and `replace`), and `settle-point` settles one that no record does, with a reason.
- **The open points are a form at the end of the chat** (`web/screens/chat/PointsForm.tsx`): each takes one of the session's choices, by click or by its number key, or her own words.
  What she answers is sent together as one call (`respond`); a point she leaves empty stays open.
- **The outline lists the open points** and those left for later; what is settled stands beside the chat as records and is not listed on the left (her answer to SETTLED-1).
- **Going back** (`OwnEntry.tsx`, `server/chats/rewind.ts`): each of her messages and sets of answers has a way back to just before it.
  The project is then as it was at that moment, the session's calls since are undone, the session's conversation continues from the turn before, and what she had written returns to the field or the form.
  What she did beside the chat since (a confirmation, a thread) is done again where its record is still there.
- **How it goes back**: before each of her messages the prototype copies the project's rows out of the database, and going back puts the copy in (`server/rows.ts`).
  lodge's server has no such operation, and its events cannot be deleted; the prototype lifts that rule on its own database.
- **A chat of a project made in the prototype is kept between runs**, with the project as it stood (`server/chats/keep.ts`), in the cache folder of the machine and never in the repository.
  The made-up projects and their chats start anew with every run.
  The chat is written to its file after every change, one write after the other and with no timer between the change and the write.
  Where a write fails the chat's page says "This chat is not saved" until a write works again.
- **A rename gives the project its new name as its address** (her, 2026-11-30: "I don't like it that the address is the first temporary one").
  lodge's server has no rename, since a project's name is its key, so the prototype makes the project anew under the new name and moves its rows over; the earlier name still leads to it.
  Going back to before a rename gives the project its earlier name, label, and address again (her, 2026-11-30: "so a rename can't be rewound currently?").
- **She can rename a project herself**, in Settings under Project (her, 2026-12-01: "Can I also manually change the project name?").
  It is the same move as an accepted rename, noted in the chat as a call of hers (`rename`), listed in the Log, and undone there; it is refused while the session replies.
- **From the chat to the plan** (her, 2026-11-30: "it's not entirely clear from the chat action what clicking the button would do", and "having to first figure out where to navigate and finding a quite bare page without a lot of context is not great").
  A proposal's line says what accepting does; once accepted it carries a button that opens the plan (her answer to HAND-1: "stay in the chat but have some obvious button where the plan accept action was to open the planning page").
  The plan's page says that it came from the project chat, links back, and lists what the chat had settled (`web/screens/tasks/FromChat.tsx`).
- **The move button names the step it leads to**, in place of "Give the go", and is off while the step has not left what lodge requires; lodge refuses the move then ("mock must leave a mock at entry 1").
- **A session's call after its reply is refused**: the first real chat showed a reply that came before its records.
- **The session's instructions name nobody**: "the author", and records worded about the project (her, 2026-11-30: "the tool should assume a neutral identity on an author unless otherwise stated somewhere. And possibly not even write points like "She uses the ..." but reword it differently?").

First real turn with the form, on the made-up seed swap: three answers came back as three records, each settling its point, an earlier record that one answer contradicted was replaced, and the reply came last.
It also asked a new question in its reply and not as an open point, so the instructions now say that a reply holds no question.

## The roadmap: parts of a project, in Overview

From her account of how her projects go (2026-11-30): "Every project I did so far had its first plan in some broad overview shape and then that was slowly turned into smaller tasks and plans and implemented.", and her question "where and how the results of this plan would be displayed, as it's effectively then the roadmap of the project".
On the proposal in the chat: "this would also not be "plan the first version" but rather something like "Plan/Build a Roadmap for xyz"".
The first version, built from the sketch she called "a good start".

- **A part is one call in the chat's list** (`part`): a name, one line on what it is, a mark that it needs a mock, and the earlier records and open points that belong to it.
  Later records and open points name their part themselves.
  In the chat a part is one line where it came up.
- **The first chat ends in a roadmap, not in a plan**: the session names the parts, which the chat lists in their order, and proposes the roadmap under them; her yes puts them on the roadmap and creates no plan.
  The made-up seed swap ends this way.
- **Overview opens on the roadmap** (`web/screens/roadmap/`): the parts in order, each with its place, name, how far it is (proposed, not planned, its plan's step), and how much the chat settled and left open for it.
  Unfolded, a part shows its plan, those records, and those open points.
  The switch above it has two views, "Roadmap" and "By attention"; the second is the Overview as it was.
- **Changing it there**: "Plan this part" creates a plan for the part, a part moves by its grip or by two arrow buttons, a part is added, moved to later, dropped, or taken up again.
  Each change is a call of hers in the chat's list (`part`, `part-move`, `part-set`, `part-plan`), so the session reads it at its next turn, the chat shows it as a quiet line, and going back takes it back.
- **To-dos** stand under the parts: one line each, with a part or none, added by her or by the session (`todo`, `todo-done`).
- **A plan's page names its part**, links back to the roadmap, and lists what was settled for that part.
- **Beside the chat, the records group by part**, with a switch to the areas of the specification; an open point in the form carries its part's name.
- **A reply that retells the turn** (her, 2026-11-30: "that's still duplicate information"): the instructions alone did not stop it, so a session's reply in a turn that made calls is sent back once, with the request to strike what the lines already say; a turn may end with no reply.
- **A turn that ends without its reply says so in the chat.**
  The first real turn with these calls tried to make them through a shell function, which the session's shell refuses, and ended silent, and a later turn sent its calls to the background and waited for them in a loop that never ended; a session now has the calls as tools and no shell.

- **A part rests on what the chat holds** (her, 2026-11-30: "Should every part in the roadmap have some evidence it's based on?"): a part the session names without a record or an open point of the chat is refused, and so is a record or a point that another part holds already.
  A part she adds needs none; its row says "No records or open points".
- **A check of the roadmap before she sees the proposal** (her: "Might a light per item judge/review be worth it?"; `server/chats/judge.ts`, `review.ts`): for each part the proposal asks the go for, a model with no tool reads the part's line beside the statements of its records and its open points, and answers whether a record belongs to another part and whether the line claims something nothing backs; one more call reads the whole roadmap for a part placed before one it needs, and for a part too large for one plan.
  What it finds goes to the session first, once, as a refusal of the proposal; the session takes its parts back with `withdraw-parts`, names them again, and proposes again.
  What the check still finds then is kept with the proposal and shown under the part in the chat, and on the part's row in Overview until she answers.
  A check that fails or cannot be read is kept as failed, shown as "Check failed", and can be run again while the proposal waits; no finding blocks her answer.
- **Which model checks** was measured on a made-up roadmap of six parts with four planted faults, two runs for each model: Haiku and Sonnet both caught all four, Haiku added four false findings in twelve per-part calls and Sonnet none, and neither called the too-large part too large unless it saw the whole roadmap.
  So both shapes of question run on Sonnet.
  One roadmap and faults the agent wrote itself: a small sample.
- **A corrected record stays in its part**: the server dropped it from the part before, so a plan's "Recorded for this part" lost every record that was replaced (`server/chats/standing.ts` now reads a part's records the way the page does).

- **A roadmap can be revised, before the go and after it** (her, 2026-11-30: "can a proposed roadmap be revised before it's accepted (or after)?", and of changing a part in place: "should be possible for me or the session"): a part's name, its line, and whether it has a screen change in place (`part-edit`), a record or an open point moves to another part or out of every part (`place`), and a part moves on the list (`part-move`).
  She does it in Overview: "Edit this part" on the row, a "Move to part…" menu beside each record and open point, and a folded group "No part" for what belongs to none.
  The session does it with the same three calls; each change shows as a quiet line in the chat, and going back takes it back like any other entry.
- **A waiting roadmap proposal stands for the parts as they are when she answers**: a change to a proposed part and a further part the session names both join it, so nothing is proposed twice.
  Before, a part named after the proposal was left out of it, and the session could not change a proposed part at all while the proposal waited.
  A change to a part removes what the check found about it; the waiting proposal then says how many changes its parts took since the check, and "Check again" runs it once more.
- **A session splits a part with one call**: `part` takes records and open points that another part holds and moves them, and answers with what moved.
  A point that waits for a part not named yet is opened without a part and named in the new part's `points`; the answer to `open-point` says so.
  Before, both were refused, and the refusals did not say what to call: in a real chat a split took five refused calls, with each point opened under the wrong part, taken out, and put into the new one.
  A session's call that takes something out of its part only on its way into another gets no line in the chat (`passingPlaces` in `web/screens/chat/notices.ts`).
  Real turn, on a made-up repair café: asked to split the first part in two and to note what the new part's plan has to settle, the session made one `open-point`, one `part`, one `part-edit`, and one `part-move`, with no call refused.
- **A record can be in more than one part**: a part holds it, and `share`, or `shared` on `part`, puts it into further parts as well.
  Overview and "Recorded" list it under each of them, with "Also in" and the other parts' names on the roadmap.
  The roadmap's check is told which records are shared and that each part builds only its share.
  Before, a record that said what two parts build sat under one of them, and the check read all of it as that part's work: in a real chat it reported that a part needed the web page a later part builds, the session answered by writing about the record in the part's line, and the finding stayed on the part.
- **One decision, several entries**: `add` takes `entries`, two or more, each with a title, a text, and its part, and makes one decision that creates them all, as lodge's own `add` allows.
  It is for things that stand side by side and each get built, such as three ways to use a tool; properties of one thing stay one entry, and an "or" stays an open point.
  A part holds entries: Overview and "Recorded" list each entry on its own, with the decision's title beside it, and a record with one entry reads as before.
  The chat keeps one line for the decision, which names its entries; opened beside the chat, the record lists them with their texts and parts, and she confirms all of them with one click.
  `replace` with `entries` corrects a record entry by entry and can turn one entry into several; an entry it leaves out is retired.
  The check of a record against her words reads every entry's text.
  Before, each decision had exactly one entry, so "command line, web page, and MCP server" was one sentence that could sit under one part only.
  Real turns, on the made-up choir's list: from the opening message the session wrote "Ways to use the tool" with three entries by itself; in the earlier chat, asked to say each way on its own, it replaced the record that sat under four parts with four entries, each in its part.
  Held under the record's ID where the record has one entry and under the entry's own where it has several (`server/chats/entries.ts`), so chats from before read unchanged.
  Not there: her own control to cut a record into entries, and an entry's text read back from lodge; the page shows the text the session gave.
- **A roadmap comes back to the session twice at most**, not once, with the instruction to fix a record that spans parts and never to answer a finding in a part's line.
  The check of each part also asks whether its line talks about another part, a record, or the roadmap.
  Real turn, on a made-up choir's list of sheet music offered three ways: the session named a part for each way, shared the one record that names all three among them, and the check found nothing on its first run.
  Not there: a control of hers to share a record, and a share in the log with undo; "Move to part" moves the record and "No part" takes it out of all of them.
- **An entry is read on its own.**
  A decision is cut into entries only where its pieces could go to different parts or change independently; choices that describe one thing together stay one entry.
  An entry's title names its subject, and its text is a whole statement for somebody who has not read the chat.
  The rule that every `several` answer becomes one entry for each choice is gone: in her chat it had made entries such as "Question text", which say nothing without the decision above them.
- **A later answer extends the entry it is about**, with `add` and `extends`, where it used to make a second entry beside it ("Web view" and "Web view is read-only").
  The new decision edits the entry, the earlier decision stays in force, the entry stays in its part, and the check reads only what is new against the quote.
  The chat and the list beside it show the entry once, under the later record.
  An `add` whose title contains a standing entry's whole title is refused once and has the session choose: `extends`, or `extends: null` for a different thing.
  Undo of a record that extended an entry, or that a later record builds on, is refused, as for a record that replaced one.
- **Nothing a session writes down as brought up ends up nowhere.**
  What follows from other answers is said by a record of that turn or goes on the list; what an agent can do through one way into the project, and how something gets into it, are listed.
  A check finding is never answered by making a record vaguer.
  Real turn on a copy of her chat: of two things said about standing entries, the session extended one ("MCP server") and made a new entry for the other ("Web view shows codes without an answer") by naming it a different thing.
  Not there: the Records screen and the overview still list entries flat, and existing entries are not merged by themselves.
- **Entries that cannot be read alone are found, and entries about one thing can be merged.**
  Beside the checks of a record, one more reads the entries it wrote: whether each is understood on its own, and whether one is only a property of a thing another entry describes.
  What it finds goes to the session once, like the other findings, and is never shown to her: it is about how the session cut its record, not about her words.
  `merge` folds entries into one of them: one decision edits the entry that stays and retires the others, the earlier decisions stay in force, and the merged entry is in every part that held one of them.
  A merge takes no quote: it rests on the words the earlier records rest on, a check reads it against what the entries said before, and it is confirmed with those words where the check finds nothing.
  What the check still finds after the session's second try shows under the record.
  Real turn on a copy of her chat, asked to fold together what describes one thing: four merges took in nine further entries, and the check held one of them for a sentence the earlier entries had not said.
  In a fresh made-up chat the entry check ran eleven times and found nothing, since the session extended its entries by itself; asked alone about three made-up entries with two faults, it found both.
  Not there: a "Merge" control of hers, a mark on the page that an entry was merged, undo of a merge, and "Check again" on a merged record.
- **A chat's file is written beside itself and moved into place**, so that a restart never reads half a file.
  A hot reload had read one mid-write, failed, and left the running prototype without its chats until it was started again; the file was whole.
- **A rewind of the chat takes the sessions with it** that were started on tasks made since.
- **A proposed roadmap is one line in the chat**: "Roadmap · 4 parts · Waiting for your answer · Check found nothing", with "Show the roadmap".
  The block with a line for each part is gone, and so are the lines for each change to a part ("The session moved the part …"): the roadmap stands beside the chat as it is now, and the line counts the changes since the proposal.
  A check that found something, failed, or ran more than once keeps its own line, which unfolds to what each run found.
  What she decides about a part (later, dropped, a plan) still leaves a line.
  Not there: what a part's line said when it was proposed, once it was changed; and parts a turn names without proposing the roadmap show on the card only.
- **A record from an answer of hers is called "From your answer"**, where it said "In your words".
  The session words every title and statement, and it words the offered choices too: in her chat 11 of 12 records were marked as her words, and 7 of her 9 answers were clicked choices.
  The opened record shows what was asked, her answer, and how she gave it: "An offered choice you took", "Your own words", or both; a record from a message says "From your message", and a merged one "From your earlier answers".
- **Answering confirms, and lodge keeps as her words only what she typed.**
  A record from an answer still stands confirmed once its check finds nothing.
  The decision's quote holds what she typed and nothing else: an offered choice is the session's wording, so that she took it is one sentence of the session's own in the decision's reasoning ("Asked “…”, the author took the offered choice “…”.").
  Her confirmation carries what she typed, or "Confirmed by answering in the project chat." where she only took choices.
  A record from a message keeps the message as her words, and a merged one keeps what she typed for the entries it folds in.
  Not there: records made before this keep their old quotes, and lodge has no kind of confirmation that says "by answer", so the phrase stands in the field for her words.
- **A row beside the chat opens under itself.**
  A record with several entries used to open under the first of its rows, wherever she clicked, with all of its rows marked as open; now only the row she clicked is open.
  A row is an entry, so it opens the entry: its statement, the decision it comes from with the entries that decision also made, her words, and the threads; the decision's line in the chat still opens the whole decision with all its entries.
- **The list beside the chat counts entries**, which is what its rows are: "12 entries · 1 not confirmed" where it said "8 records" above more rows.
- **The Specification tab of Records reads as a page.**
  Each entry shows its title, its statement, the parts of the project it belongs to, and how far it stands: confirmed, waiting, or "Assumed by the session"; an entry that grew from several records says "From 2 decisions".
  "Group by" switches between the areas of the specification and the roadmap's parts, each with its line; an entry of two parts stands under both, and what is in no part comes last.
  Parts, the assumed mark, and the count come from the project's chat, so a project without a chat shows areas and statements only.
  The switch is the one beside the chat, where it now reads "Group by: Part, Area" too.
  Mocked in the conversation first, with her project as it would read under the new entry rules; her answer to the three ways it could be structured: "A".
  Not there: an area is not split when it grows large, and the list beside the chat still counts records above rows that are entries.
- **A reply beside a refused call is not taken.**
  A session sometimes sends its reply in the same message as other calls, and the model makes all calls of a message before it reads an answer.
  Where one of them was refused, such as a roadmap that its check sent back, the reply used to end the turn: the session's fixes were refused after it and the chat stayed silent with a draft roadmap.
  The server now knows which calls came in one message, from the call IDs the command line passes on and from the turn's output, and refuses such a reply with the instruction to read the refusal first.
  The instructions ask for the reply in a message of its own.
  Seen in 6 of 64 turns of her chats and the scratch chats: calls refused after the reply, in 2 of them because the reply went out beside a refused call.
  Checked with two scratch chats run to their roadmaps, 12 turns: no reply went out beside another call any more, so the refusal itself was not met there.

Real turn for the revision, on the made-up tool shed: asked, while the proposal waited, to rename the third part, do the opening days second, and add a part for the damage ledger, the session made one `part-edit`, one `part-move`, one record, and one `part`, and ended the turn without a reply and without a second proposal.

First real turn with the check, on a made-up tool shed whose brief asked for the reminders first: the session put them first, the check sent the proposal back, the session named the six parts again with members and tools before loans, said why in the proposal's line, and one finding was left on a part.
That finding was a weak one, which is the check's cost: she reads what the session did not agree with, right or wrong.
Not settled: the check does not know what she asked for, so it argued against her order; the session followed the check and gave its reason.

First real turn, on a made-up tool library: four records, four parts in an order with a reason, two of them marked as needing a mock, and one roadmap proposal.

Not in lodge, beyond the calls themselves: a plan knows nothing of a part, and lodge has one list of steps for every plan, so the plan of a part without a face still starts at the mock step and cannot leave it.
The agent's choices, not hers: that "Plan this part" is her button and not the session's proposal, that a part the session names is not on the roadmap before her go while one she adds is, that the session changes a part on the roadmap without asking first, as it adds a record, and that a part added to a waiting proposal is not checked.

### Visual review of the roadmap in Overview

The agent's own look at the rendered page, wide and at phone width, on the made-up seed project.
What it found is fixed:

- **Moving a record or an open point to another part** is one icon at the right edge of its line, in one column, and the icon opens the menu of parts.
  A native menu stood beside every line before, each at another place across the row, and took a line of its own at phone width.
- **A part's plan card is titled "Plan"** and shows who has the plan and how long it has been at its step.
  The part's name and the step stand once, in the row above it.
- **A proposed part says nothing about being proposed** beyond its chip; the banner above the list says once that the parts wait for an answer, and links to the chat.
- **One primary button at a time**: "Plan this part" is away while the part is edited.
- **The chat card is as wide as the roadmap** under it, so their edges line up on a wide window.

A second look (2026-12-01) at the rest of the place found more, fixed too:

- **A record's chip takes the width of its line** and wraps only where the line ends; it kept a width limit of its own before, so a long title wrapped early.
- **A part under "Later" or "Dropped" shows no step** while it has no plan, and says nothing about records to come; its group says where it stands.
- **A part under "Later" can be dropped from there, and a dropped part can be moved to later**, each beside "Put back on the list".
- **The group "No part" is inset** under its title.
- **The to-dos and the tick box of a part's form are set in the page's size.**
  They shared a class name with the writing check's line and took its small, faint type.
- **In "By attention" the group headings end where the cards end** on a wide window.
- **"Automatic check" heads a part's findings once**, with one line for each finding.

Looked at and left as it is: the folded groups' headings with their counts, a ticked to-do, a to-do's part as a chip, a check's findings on a row at phone width, and "By attention" for a project with a roadmap.
Not looked at: the to-dos at phone width.

## A log with undo

Her question (2026-12-01): "Should there be a general log for all actions with the option to revert things?"
Seven sketches in the session followed, and on her "build it" the part that the chat's list of calls can carry was built.
Nothing of it is in lodge proper; her ruling on scope: "changes to lodge proper are not outside the scope of this".

What is there:

- **A place called Log**, after Records in the rail, for one project at a time.
  Its place in the navigation is the agent's guess.
- **One line for each thing done**, under day headings: its time, who did it, an icon for the action, the action's words, and a chip for the record, part, plan, or to-do it was done to, which leads there.
  At the end of the line is an Undo button, when it was undone, or why it cannot be undone.
- **A second line says what was there before and is there now**: the earlier name, the part a record came from and went to, a part's place in the order, or the changed words of a description.
  Her question (14:35): "could the log be more informative formatted/structured than just text?"
  Two sketches and a self review came first; the words "Postponed" and "Reordered" of the second sketch became "Moved … to later" and "Reordered" after the text judge, to match the roadmap.
  A long title is cut inside its chip, so it reads in full only on the record's page.
- **Oldest first, opened at its end**, after her "flip it, I think that would be more intuitive" (2026-12-01 14:30); the sketches had newest first.
  On her "maybe the log should also just have ordering and filtering anyways?": a switch for the order, a filter by who did it, and one for what can still be undone.
  Which filters are worth having is the agent's guess.
- **A session's turn is one line** that says what it holds ("Recorded 1 record · added 8 parts") and unfolds to its single changes, each with its own undo.
  There is no undo for a whole turn.
- **Undo works for** adding, editing, moving, parking, and dropping a part, moving records and open points between parts, ticking a to-do, a record, accepting the roadmap, and renaming the project.
  It writes ordinary calls that put back what was there, and one call that names them, so a session reads an undo as it reads any other change (`server/chats/undo.ts`, `server/chats/history.ts`).
- **Undoing a record** writes a new record titled "Undone: …" that replaces it and retires its entry, in the session's role and confirmed as the person.
  The new record shows in the chat and in the record's part like any other; whether it should is open.
- **Undoing the roadmap's acceptance** puts its parts back to proposed, and the proposal waits again.
- **Refusals** follow the table below, plus three the prototype adds: a plan cannot be dropped, a record that replaced an earlier one cannot be undone, and an added part cannot be undone once it was changed.
- **An undo cannot be undone.**

Not built: merges, work that is not merged, the queue, the two dialogues that ask first, and the "narrows" and "confirms" halves of the record rule, which the chat's calls do not carry.
Checked on the rendered page at 1280 wide and at phone width, on a scratch server; not checked: the two other looks, and the light scheme at phone width.
The sixth place did not fit the rail at phone width, so the places there share the width and the project's name is cut shorter.

What the sketches settled on:

- **One log for each project**, of everything done to it, attempts included, newest first.
  A chat session's turn is one entry that unfolds to its single changes, and a merge is one entry.
  An undo is an entry itself, and the entry it undoes stays and says so.
- **Work that is not merged is not in the log.**
  It is a list in the Sessions place, one row for each plan, since the tasks of a plan share one branch and merge together.
  The row leads with the next action: answer, merge, or open; stopping and dropping sit behind a menu.
- **When an undo is refused**, the entry says why and names what to undo first:

  | Entry | Undo is refused when |
  |---|---|
  | Change to a part | A later change touched the same field of the same part |
  | Record | A later record replaces, narrows, or confirms it |
  | Merge | Taking its commits out does not apply cleanly, or the checks fail with them out |
  | Accepting the roadmap | Any of its parts has a plan |
  | Rename | The project was renamed again later |

- **A record is never removed.**
  Taking one back writes a new record that says so.
- **lodge changes the main branch itself on the author's request**, for a merge and for the undo of one.
  Her words: "I don't see why lodge can't change main on an author request".
  The checks run before the branch moves, only a person can ask, and history is only added to.
- **Every change to the main branch goes through one queue**, each checked on top of the one before it, so that none is overtaken while its checks run.
- **Merging asks first**, with a link to the change, whether the author has opened it, and the review's verdict.
- **Dropping a plan's work asks first.**
  It stops the plan's sessions and deletes its branch.
  The records the work wrote are listed with a tick box each, and the author chooses which to take back; those not confirmed start ticked, and one that others build on cannot be ticked.

What lodge proper lacks for this, read from `ts/src` on 2026-12-01:

- A decision stores what it replaces, narrows, and confirms, so dependence between records can be read.
- lodge reads the repository to check claims, and writes to it only when it exports records.
  Merging, reverting, running the checks, and deleting a branch without a session are new for the runner.
- A merge is not kept as an event with its commits.
- Records are kept by the server and not on a branch, so they count for the project as soon as they are written.
- Not checked: whether parallel sessions get working copies of their own.

Wording that is the agent's guess: "checks" for the gate, and "main branch".

## Checks of what a session writes: what is there

The author, 2026-12-01, after a real chat of hers was read back: "I'm also wondering if more things could benefit from an automatic review step", and on the roadmap's check: "is that working well and is the interaction and logging there good?".
What the reading found: a record marked as her own words said more than she had said and was confirmed in her name at once, and the roadmap's check left no trace of what it found.

- **A record in her words is no longer confirmed at once.**
  A model with no tool reads the record against the quote and the open points it settles (`server/chats/checkers.ts`).
  It asks whether the record says more than her words, or says it more firmly, and whether the reasoning only says that she chose it.
  Clean: the record is confirmed with her words, and the page shows nothing new.
  Not clean: the record stays "Not confirmed" with the finding under it, and the open point it would settle stays open until she confirms the record.
- **An open point is checked** for asking two things at once, and for choices that can be true together.
  A recommendation needs a reason (`why`), which the form shows under the choices; without one the call is refused, with no model involved.
- **The reply is checked against her questions**: one she asked that neither the reply, nor a record, nor a new open point takes up is listed under the reply as "Not answered".
  The check runs only where she wrote a question mark.
- **One send-back for each turn.**
  The checks run beside the session's calls and nothing waits for them (`server/chats/checks.ts`).
  The reply waits: its first `say` comes back once with everything the checks found, together with the second look at the reply that was there before.
  What still stands after the session's second `say` is kept in the chat's list as a `check` call and shown to her.
  A turn that ends without a reply closes its checks the same way.
- **The roadmap's check is kept**: each run is a `check` call with what it found, shown as one line before the proposal ("Roadmap check · 2 runs · 2 findings, then nothing found") that unfolds to each run.
  The Log has the same line in the session's turn, and parts a session named and took back in a turn no longer count there.
- **A check that could not run says so**: "Check failed", with "Check again" on a record and on a waiting roadmap.
- **The Log** lists a check of a record or an open point that found something, and a turn that left a question without an answer.
- **Who answers the checks**: the model beside a real session (`LODGE_PROTO_SESSION=claude`), or any command given as `LODGE_PROTO_ASK`, which takes the question as its last argument and prints the answer; without either nothing is checked and records in her words are confirmed at once, as before.

Not built: a record whose check failed is checked again against its statement only, without its reasoning; a point's and a reply's check cannot be run again; the Log gives a check's count and not its findings; nothing is checked when she changes a record herself.
The agent's choices, not hers: that a failed check leaves a record unconfirmed, that a changed proposal is not checked again by itself, that the roadmap's check still holds the proposal up while the others do not, and that a finding is worded to her as "you".

Checked on a scratch server with a stand-in command for the model: a turn with one clean record, one record that overstated a question, an open point with overlapping choices, and an unanswered question came back once with three findings and kept three `check` calls; a record's failed check, a roadmap sent back once, a changed proposal, "Check again" for both, and her confirming the held record, which settled its point.
Not checked: a turn of a real session under the new instructions, the real model's findings and how often they are wrong, and the two other looks.

## Answers as her words, and points that wait: what is there

The author, 2026-12-01, on a real chat of hers under the new checks: "how come some of the points are now unconfirmed and some are confirmed?".
What the reading found: the session had marked a record as its own wherever her answer was a choice plus a note, and where it had added something of its own to her words.

- **An answer is read with its point.**
  A choice she took says what the choice says, "Both" takes the choices it points at, and her added words count too.
  A record from an answer quotes the whole answer, and the check reads the quote beside the point and its choices (`server/chats/checkers.ts`).
- **A record that would say more than she did is split**: the record keeps to her words, and what the session would add is a point of hers or a record of the session's own, by who settles it (see "Who settles what" below).
  Her words: "would it make sense to mark something as confirmed "a database" with an open question "which"? not everything might have to be settled right there and then."
  The session's instructions say so, and so does the send-back of the record check.
- **An open point can wait** (`later`), after her "there should be a rule for what becomes and open question and what should be settled now. That depends on the point of the step in the project I guess?".
  The rule: a point may wait when every one of its answers leaves the project's parts and their order the same; otherwise it is asked now.
  The check of an open point tests a waiting point against that.
  A waiting point stays out of the chat's form: the chat notes it as "Left for later", the outline lists it, and the roadmap shows it at its part with "Ask now".
  It enters the form when she creates the part's plan or presses "Ask now" (`server/chats/points.ts`); no session turn is needed for that.
  A roadmap is not proposed while a waiting point belongs to no part, and its proposal says how many points wait.
  A plan's page lists the open points of its part.
- **A choice that joins others is refused** (`server/chats/choices.ts`), after her "both of these could be multiple choice instead of three answers" on two points that offered two answers and "Both" as a third.
  A point could take several choices already; the session had not used it.
  "Both", "All of them", and a choice that names two of the others are refused with the advice to give `several`, and the check of an open point reads such a choice as a sign that the choices hold together.
- **A finding about a record's reasoning alone does not hold the record**, after her "why was that decided that way? I explicitly answered that above" on a record that said what her chosen answer said and stayed unconfirmed.
  The check had objected to the reasoning, which repeated the reason shown under the recommended choice she took.
  The record check now gets each point's recommendation and its reason, and says whether a finding is about the statement or the reasoning (`server/chats/checkers.ts`).
  A record with findings about its reasoning only is confirmed, the session is told once, and nothing is shown to her (`server/chats/checks.ts`).
- **What a running turn writes is shown, and cannot be acted on until the turn ends**, after her "it's a bit confusing when something is shown and I try to interact with it but the turn is not yet over so something new comes along and the ui shifts".
  She chose this over showing nothing until the end, and over the page as it was with nothing moving above her cursor.
  While the session works, a record of its turn says "Not final yet" and cannot be confirmed, a proposal shows without its buttons, and the open points show as their questions only, headed "Open points so far" (`web/screens/chat/PointsSoFar.tsx`).
  The form, the buttons, and "Confirm" appear when the turn has ended.
  The server refuses the same while a turn runs: an answer to open points, an answer to a proposal, and the confirmation of a record the turn wrote (`server/chats/guard.ts`).
- **A roadmap waits for the open points.**
  A roadmap proposal is refused while a point that is asked now is open, a point whose record is held included, since its answer could change the parts (`askedNow` in `server/chats/points.ts`).
  A proposal that waits when such a point comes up shows without its buttons and says "Answer the open points first: the answers may change the parts.", and the server refuses its acceptance.
  A point that waits for its part's plan holds nothing back.
- **A point can be talked through** (`SESSION-CHAT.md`, "Talking a point through").
  Where she wants to discuss, asks what the session thinks, or answers unclearly, the session writes no record and opens no new point: it calls `discuss` on the point and replies in prose with what the matter turns on and what each way means for the project.
  Such a reply may end with one question, the only place where a reply asks, and the discussion lasts until she says what she decides.
  The point stays in the form with "In discussion", the outline says the same, and the chat has a quiet line where it began.
  The reply's check counts a wish to discuss as a question that only a reply which talks about it answers.
  Checked with a real session on a made-up project: an answer "let us discuss this" beside a clear one gave a record for the clear one, `discuss`, and three paragraphs ending in one question; a follow-up question of hers was answered in prose with no call; her stated decision then gave the record with her words and settled the point.
  Not built: nothing ends a discussion she simply leaves.
- **Who settles what** (`SESSION-CHAT.md`, "Who settles what"), her answer to STYLE-1.
  What a person who uses the project would notice is hers: the session asks it as an open point whose choices each carry one line on what taking it means for the project (`means`), and recommends none.
  The form shows that line under the choice, under "Under each choice: what it means for the project.".
  A point takes `means` or a recommendation, never both, and the point's check asks whether a recommended point is one she decides and whether a `means` line argues for its choice (`server/chats/checkers.ts`).
  What only changes how the project is built is the session's: it records it without asking, and the chat lists such records apart, under "Assumed" (`web/screens/chat/blocks.ts`).
  Each has "Ask me instead" (`web/screens/chat/AssumedLine.tsx`): the record is taken back, the chat says so in a quiet line, and the session's next turn asks it as an open point with `means` and no recommendation (`server/chats/instead.ts`).
  The button is gone once she confirms the record, and the server refuses the click while a turn runs.
  A small detail she answers in a moment may still be asked with a recommendation, and a build choice with weight that can wait for its part's plan is a waiting point with one.
  Checked with a real session on a made-up project, five turns: seven points on what the tool does came with `means` and no recommendation; told that storage did not matter to the author, the session recorded a storage choice of its own, which showed under "Assumed"; "Ask me instead" took it back and the next turn asked it with three choices and their consequences.
  A check reads each record of the session's own for whether a person who uses the project would notice what it settles, with the titles of what she has settled beside it (`aboutAssumed` in `server/chats/checkers.ts`).
  The session hears the finding once and can narrow the record and ask the rest; what still stands shows under the record's line as "This may be yours to decide." with what would be noticed, above "Ask me instead".
  The point's check counts a `means` line as arguing when it judges the choice, such as whom or what size it suits, and choices that each go one step further than the one before as excluding each other.
  Checked with a real session on a made-up project, six turns: three first points came back from the check for `means` lines that argued, and the session opened them again with lines that say only what follows; asked to settle the technical side, it recorded a server, a web app, and what happens to a returned entry, the check found the last two and the server to be noticeable, and the session turned the web app into an open point and left the other two with their findings on the page.
  Looked at on the page at desk and phone width; at phone width the button stands under its line and its finding.
  Not built: the session cannot take a record of its own back itself, only narrow it; a made-up session only takes the record back and asks nothing; working preferences that are said once and kept, per person and per project, and the session offering one; the check's wording that names what she has settled was changed after the run and not run again.
- **Working preferences** (`server/preferences/`, `web/screens/settings/PreferenceSettings.tsx`), her answers to PREF-1 and PREF-5.
  A preference is one sentence in her words on how sessions work with her, kept for all projects or for one, in a file outside the repository.
  Settings has a tab for them with the two lists; a sentence is saved at once, and can be edited, moved to the other list, or removed.
  A check reads a saved sentence after the fact and puts what it found beside it (`server/preferences/check.ts`): it asks for something against a fixed rule, and is then given to no session; it says what a project does and not how a session works; or it disagrees with another sentence, where the project's one applies.
  A session's instructions end with the sentences in force, and the point's check and the check of the session's own records read them too, so that neither sends back what she asked for.
  A turn after a change to them reads the chat anew, like one under changed instructions.
  The session suggests a preference with `suggest-preference` when she says how it should work from now on, and when she takes a record back for the second time in a chat, which the server marks on the `ask-instead` (`server/chats/instead.ts`).
  The suggestion stands in a card beside the chat with the sentence in a field, "Keep for all projects", "Keep for this project", and "Do not keep" (`web/screens/chat/PreferenceCard.tsx`); a kept one leaves a quiet line in the chat.
  While preferences are in force the server has each record, open point, and reply of the session say whether one shaped it, and refuses the call that leaves the answer out (`followed` in `server/chats/calls.ts`), since a session otherwise left it out on replies.
  What a preference shaped carries a small icon (`web/screens/chat/FollowedMark.tsx`) that opens a menu: "Show the preference", which reads "The session says it followed: …", "Open in Settings", and "Hide these icons"; "Look" brings them back.
  The same icon marks the tab in Settings (`web/parts/preferences.ts`).
  Checked with a real session on a made-up project: four sentences were judged as meant on saving (kept, against a fixed rule, a project decision, a disagreement); under "Recommend an answer on every point." four points came with a recommendation and the icon, and no check sent them back; "from now on" in a message brought the card, and the kept sentence shortened the replies, the last of which carried the icon.
  Looked at on the page at desk and phone width.
  Not run: the suggestion after a second "Ask me instead", and a sentence that the check found to be against a fixed rule being kept from a session.
  Not built: the defaults shown as sentences; "Record it in the project" for a sentence that says what the project does, which the instructions ask the session to write down instead, not seen in a run; a pattern across projects; whose preferences these are once a project has more than one person; "last used" in Settings; open points that stand are not put again after a change.
- **A name is suggested in a field beside the chat** (`web/screens/chat/NameCard.tsx`), her answer to NAME-1.
  The session suggests a name with `suggest-name`, and no longer proposes a rename, which is refused.
  The suggestion fills a field at the top of the right panel, with the session's sentence on where the name comes from, "Rename", and "Keep “<the current name>”".
  She types over it to use a name of her own.
  A later suggestion takes the earlier one's place, and her own rename, here or in Settings, clears it (`server/chats/naming.ts`).
  The chat gets no line for a suggestion, only the one for the rename itself.
  In a narrow window the card is pinned over the message field, folded to "Project name Suggested: <name>".
  The instructions say when: once, when the chat has settled what the project is for and it still has its dated name, and not again after her rename or her "Keep" unless she asks.
  The session can take back a plan it proposed (`withdraw-proposal`), whose line then says "Withdrawn by the session".
  What the review of the earlier proposal had found, on a scratch server: a waiting rename proposal did not show the proposed name, the name could not be changed there, two proposals waited at once, and after her own rename an earlier proposal still renamed the project to its name.
  Checked on a scratch server by calls and on the page at desk and phone width: a second suggestion replaced the first, a typed name renamed the project and moved the page, a further suggestion was set aside by "Keep", and a proposed plan was withdrawn once and refused the second time.
  Checked with a real session on a made-up project: it suggested a name once, in the turn after the author said that was everything the tool had to do, and its reply did not mention it.
  A rename proposal from before that nobody answered shows as a line that says "Not done", without buttons.
  Not built: a proposed plan's title cannot be changed; "Not now" on a proposal leaves a line that says "Not done", and only the session can propose again.
- **The roadmap stands beside the chat while it forms** (`web/screens/chat/RoadmapCard.tsx`).
  From the first part the session names, a card at the top of the right panel lists the parts in order as they stand now, each with its line, "Needs a mock", what a check found, and how many of its points are open or asked when the part is planned.
  It says "Draft" until the session proposes the roadmap and "Proposed" after; then it holds the session's sentence, "Set up the roadmap", "Not now", and "Check again" where the parts changed since the check, or the reason the buttons are held back.
  In the chat a roadmap proposal is a quiet line from the start, with "Show the roadmap", and the pointer to a proposal further up leaves roadmaps out.
  Where the window is too narrow for the right panel, the card is pinned over the message field, folded to one line ("Roadmap Proposed · 2 parts") until it is opened.
  After her yes the card is gone and the chat's line leads to Overview.
  Looked at on a scratch server at desk and phone width: draft, proposed, opened from the chat's line, and accepted.
  Not built: the draft in Overview, and the check's line with its "Check again" after a failed check still stands in the chat.
- **From her visual review of the same chat**: an answer shows the choices she took with a tick and her own words set apart; a record replaced before she wrote again leaves no line; a proposal that waits further up is pointed at from the chat's end; an answered rename says the name; the header says once what waits; a part's line keeps its row with a long name; runs of the roadmap's check that ended the same are said once, and a run she started says so.

Not built: nothing stops a session from marking a record from an answer as its own, the instructions alone ask for it; a waiting point cannot be sent back to waiting once it is asked; a point without a part that waits before the roadmap shows in the outline only.
The agent's choices, not hers: that a waiting point enters the form when the plan is created and not earlier, that it holds up neither the roadmap nor other parts, and that a point that waits needs a part once the project has parts.

Checked on a scratch server with a stand-in command for the model: a record from an answer of a choice and a note was confirmed; a waiting point stayed out of the form, refused a roadmap while it had no part, showed at its part, and entered the form by "Ask now" and by the part's plan; her chat's copy at desk and phone width; a point with "Both" or with a choice naming two others was refused, and the same point with `several` showed in the form with "Take any that apply"; a record with a finding about its reasoning only was sent back once, confirmed, and left no check in the chat.
The page of a running turn was looked at with the chat's state set to working in the browser, since the scratch server runs no session: no form, no buttons, and both back once the state was idle.
Checked on a scratch server by calls: an answer and a proposal's answer were refused while a turn ran, a roadmap proposal was refused while a point was open and taken once it was settled, and a point opened after it took the proposal's buttons and had its acceptance refused.
Checked with a real session on a made-up project, two turns: its first reply offered a third choice that joined two others, the point's check found it, and the session put the point again as one that takes several; an answer sent while the second turn ran was refused; with a point still open, the session proposed no roadmap.
Checked with the real model on two made-up records: one whose reasoning repeats the recommendation's reason came out clean, and one that gave an invented reason as hers came out as a finding about the reasoning.
Not checked: a real session's roadmap proposal being refused for an open point, and whether the real model's check tells a point that can wait from one that cannot.
Not built: the roadmap's page in Overview is unchanged for a running turn, and a choice that joins others in words the rule does not know, such as "On both, with the same list", is left to the point's check.

## Planning and building a part: what is there

A first draft, built on the author's word of 2026-12-03 that this part was "poorly thought out in the UI at least and probably in a lot of interactions", and to be iterated with her.
Everything in it is the agent's choice; none of it is hers yet.

What was there before: "Plan this part" made a plan that stood at the first step of lodge's workflow, started no turn, and showed a card with that step's name; the sessions on a plan's page were made up (`web/screens/roadmap/PartRow.tsx` and `server/sessions/desk.ts` as of 290dcae5).

### What I expected, by scenario

1. **A part with nothing open**: she starts its plan, the session reads the part's records and the folder, names steps, and asks for her go; she never opens a bare page first.
2. **A part with points that waited for its plan**: those are asked first, in the form, and no steps are named while one is open.
3. **A plan she wants different**: she writes what to change, and the session changes the steps in place and asks again.
4. **A second part**: its steps may come after steps of the first part's plan, and the page says what each step waits for.
5. **Building**: one press builds every step that is ready, in order, and stops where she is needed: a step she looks at, or a builder's question.
6. **A step that is wrong**: she sends it back with her words, and a builder works on it again.
7. **A builder that cannot decide**: it asks, builds nothing further, and goes on from her answer.
8. **Going back in the chat**: the plan's talk is taken back, and what builders wrote is not.
9. **A part with a face**: its plan starts with a mock she looks at.

### What is built

- **A plan is a list of steps** (`shared/plans.ts`, read by the server and the page from the chat's list of calls): each step has a name, what it builds, how one sees that it is built, the part's entries it builds, the steps it comes after, and whether she looks at it before the steps after it start.
  A step comes after steps of its own plan or of another part's.
- **The session plans in the project's chat** (`SESSION-CHAT.md`, "Planning a part"; `server/chats/planning.ts`).
  "Plan this part" starts a turn at once and leads to the chat.
  The session names steps with `step`, changes them with `step-edit` and `step-drop`, and asks for her go with a `plan` proposal.
  A proposal is refused while a point of the part is asked now, and while an entry of the part is in no step and not named as left out.
  A turn is told at its start which plans are under way, with their entries, points, and steps.
- **A check of the plan before she sees it** (`server/chats/planJudge.ts`, `planReview.ts`): one model call asks whether a step needs something no earlier step builds, builds something no entry says, cannot be checked, or leaves part of an entry uncovered.
  The proposal comes back to the session once, and what the check still finds then shows on the step.
- **The proposal in the chat** (`web/screens/chat/PlanLine.tsx`): the steps in order, each with its text, "Done when", what it comes after, and the entries it builds, and "Accept the plan" and "Not now" below them.
  Her go makes each step a task under the plan's task; nothing is built by it.
- **The roadmap shows the plan in its part** (`web/screens/plan/`): a chip that says how far it is ("Being planned", "Plan waiting for your answer", "1 of 3 steps built", "Built"), and unfolded the steps with their states.
  A step is folded to one line unless she has something to read or do in it.
  A step that waits says what for, across parts: "A listing can be added from a form (Listing seeds), waiting for your look".
- **Builders** (`server/builds/`, `BUILD-SESSION.md`): a real agent in the project's folder with tools to read and write files and a shell, one at a time in a project.
  Reading, searching, and writing files need no check; each shell command passes the command line's own check of what a session may do unasked (its permission mode `auto`), as in a session she starts herself.
  Played on a scratch folder with a made-up step: the builder wrote a module and its tests, ran them, and reported what it ran.
  The coordinator of the plan's build starts the steps, one at a time (see "Building in a chat of its own, with a coordinator"); "Stop the builder" ends the one that runs.
  While a builder works the page says which file it reads or writes.
  A builder ends with a report or with one question; both show on the step, with the files it wrote.
- **Her moves on a step**: "Accept the step" on a step she looks at, "Send the step back" with what to change on a built one, and an answer to a builder's question.
- **The plan's page and a step's page** show the same board in place of lodge's workflow panel, and the project's log has a line for each plan and build event.
- **Going back in the chat** takes the planning back and keeps what builders did for steps that had her go before (`server/chats/rewind.ts`).

### What was played, and what it showed

On a made-up project of three parts (a street's seed swap), with a real session (Sonnet) and real builders (Haiku), the person's side sent by calls and read on the page:

- Scenario 1: the plan of "Listing seeds" came as two steps in one turn of 19 s; two builders built both steps.
- Scenario 2 and 4: for "Asking for seeds" the session asked five things over three turns before any step, among them one that reaches into the part built already (how a neighbour gets to their own listing without an account), then proposed three steps, the first after a step of the other part.
- Scenario 5: with that step waiting for her look, the roadmap said so on the step that waited for it; after "Accept the step", the next step was built and paused at its look.
- Scenario 3: asked to drop a step and merge two, the session took back the proposal, changed the steps, and proposed again in 23 s.
- Scenario 6 and 7: sent back with a question it could not settle, the builder changed nothing and asked; with the answer it went on.
- Scenario 8: going back twice took the plan of the third part away with its task.
- A restart of the server kept both plans and how far they were built.
- With the real checks on, for the third part: the plan's check took 8 s and found that two steps showed a listing "as gone", which no entry of the part asks for; the session took it out of both steps, and the second check found nothing.
  In the same turn a check of a record the session had concluded by itself found it to be the author's to decide, and the session took its own proposal back and asked her first; the turn took 71 s.

Problems found, and what was done:

1. What she wrote to a builder was handed to the project's session as her turn input, and the session opened a point about it and answered for the builder.
   Fixed: what she says and does to a builder is in no turn's input.
2. The session proposed a plan while a point of no part was asked.
   Fixed: such a point holds a plan back as a point of its part does.
3. Going back in the chat cut what builders had done since, so a built step showed as being built for ever.
   Fixed: the building stays in the list, and a step nothing runs on is marked as stopped.
4. A build that went from step to step ended for good at the first step she had to look at.
   Fixed: it pauses, and goes on after her answer.
5. A built step showed its whole report and a form, so a part with three steps filled two screens.
   Fixed: folded, as above.
6. The plan's buttons stood beside the list of steps and squeezed it.
   Fixed: they stand below it.
7. The first step of the first plan was a layer ("Listings are kept in a file") and not something a person can try, against the instructions.
   Not fixed.
8. A builder's report runs to 15 lines where the instructions ask for a few sentences.
   Not fixed.

### Not built, and open

- **A builder's shell**: her own allow and deny rules and her hooks are not loaded, only the mode's check; a file that a command writes is not in the report's list of files; and a builder has no tool to look something up on the web.
- **Looking at a step**: "Accept the step" asks her to look, and the page gives her the builder's words on how; it starts nothing and shows nothing of the result.
- **A builder's question is answered at the step, and no record is made of the answer**, although it may be a decision about the product.
  The other way would be that it reaches her as an open point in the chat.
- **Of building, nothing shows under Waiting**: a step that waits for her look or her answer is on the roadmap alone. A contract, a plan, or a shape of the code that waits for her is listed there.
- **A part with a face**: the session plans a mock as the first step with her look on it; the builder writes it as a file like any step, and the page does not show it.
- **Review**: no reviewer reads what a builder wrote, and no fix round exists; her look is the only check.
- **One folder, no branches**: every builder writes into the project's folder, which is why one runs at a time.
- **A plan after her go** takes further rows and no change to a row, unless she overturns a decision the session noted: the rows that depend on it lose their go, and a built one is built again.
- **Two plans at once** share the one chat; their turns come one after another.
- **Not in lodge**: a plan's steps, their order, and the builders are the prototype's; the plan and each step are real tasks, which stand at the first step of lodge's workflow and are not moved.
- Not checked on a phone's width beyond the narrow pane the page was reviewed in, and not checked in a project without a folder beyond the line that says so.

## Contracts, levels, and where the session waits: what is there

Built on 2026-12-03 from a discussion with the author and mocks she saw in the conversation; her words are under "The author's reactions".
What she settled: plans nest to any depth, a part or subpart has a contract that its plan is planned against, a part's contract is written roughly in the first chat and accepted when she plans the part, the roadmap's proposal stays as it was, and who gives each go adapts to what she wants.
The rest is the agent's choice.

### What is built

- **A contract** (`shared/planCalls.ts`, `server/chats/contracts.ts`, `web/screens/run/ContractCard.tsx`): what a part or subpart can do when it is built, as lines.
  The session words each line and names the entries it comes from; a line from no entry shows as "written by the session".
  What a reader could expect of the part that another part covers is named with that part.
  Open points stay open points of the part and are not written into the contract.
- **Contracts before the roadmap**: the session writes each part's contract before it proposes the roadmap, and a proposal is refused while a part has none.
  The check of the roadmap reads the contract lines beside the entries and asks two more questions: whether a line is backed, and whether an entry is covered (`server/chats/judge.ts`).
  The roadmap's proposal shows the parts with one line each, as before.
  The roadmap page shows a part's contract in a fold and a chip "Contract not accepted yet" until she accepted it.
  The session is told to ask a gap before the roadmap only where its answer could change which parts there are, their order, or which part a line belongs to; any other gap waits as an open point of its part (`SESSION-CHAT.md`, "The roadmap").
- **Levels of a plan** (`shared/plans.ts`): a plan's rows are steps, which a builder builds directly, or subparts, which get a contract and a plan of their own, to any depth.
  A step under a subpart waits for what the subpart needs built, and a subpart is built when its rows are.
  The plan's card and the roadmap tag each row "Step" or "Subpart", and the roadmap shows a subpart's rows inside it.
- **The shape of the code** (`web/screens/run/ShapeCard.tsx`): for each plan with steps, the files that will be written or changed, with the modules, classes, and functions in each, one line each, and the step that writes each.
  No step is built before its plan's shape has a go, and a builder is handed the shape for its step and the contract it builds towards.
- **A run** (`shared/run.ts`, `web/screens/run/RunCard.tsx`): each plan has one card that lists its contract, its plan, and its shape of the code as a task each with how it stands, and what each task made appears below as its own card.
  The card stands at the top of the plan's own chat (see "Planning chats and what a part needs").
  The card has "Pause after the current task" and "Resume".
- **Where the session waits** (`web/screens/run/WaitsPanel.tsx`): she ticks the places, of the contract, the plan, the shape of the code, and every built step, for one part or for every part; a project starts with the contract alone.
  At a place she ticked, the proposal waits for her go; elsewhere the session gives the go itself, the card says "Decided by the session", and the session goes on to the next task in the same turn.
  After her go the session takes up the next task without a message from her.
  Whatever she ticked, three things wait for her: a question only she can settle, which is an open point; a problem the session could not fix, which is a plan the check still finds something in; and a change to something she accepted.
- **Decisions** (`web/screens/run/Decisions.tsx`): where the session gives a go itself it notes each decision she could have made differently, with its reason.
  The run card lists them, those with the most rows depending on them first, each with "Overturn".
  Overturning takes the go from what depends on the decision and starts a turn in which the session works that task again.
- **Waiting** lists a contract, a plan, or a shape of the code that waits for her, with a link to it in the chat.

### What was played, and what it showed

On a scratch server with the made-up project "Seed shelf", first by hand through the session's calls and then with a real session, the checks answered by a stand-in that finds nothing.

1. **A part with no place ticked**: the session tightened the contract, gave its go, named three steps, gave its go, wrote the shape of the code, gave its go, and noted two decisions, in one turn.
   It added a contract line of its own, a message when a search matches nothing, and noted that as a decision.
2. **A part with the contract ticked and a point that waited**: the session asked the point and one of its own and proposed nothing; after the answers it asked a third; after that answer it proposed the contract, which waited.
   Her go started the next turn, in which the plan and the shape got the session's go.
3. **Overturning a decision**: the session asked what she wants instead, as an open point with two choices.
4. **Subparts** were played by hand only, and before each plan had a chat of its own: the real session planned each small part with steps alone, as its instructions say for a part that three to seven steps cover.

Found while playing, and fixed:
- lodge's tasks nest one level deep, so a subpart cannot hold tasks: every row at any depth is a task under its part's plan (`server/chats/planning.ts`).
- A step that only the shape of the code holds back said "Waits for earlier steps"; it says "Waits for the shape of the code".
- After an overturn the run card said "being worked out now" while a point was asked; it says how many points are asked below.
- An overturned decision in a plan left the shape of the code accepted although it rests on the plan; the shape loses its go with it.

### Not built, and open

- **A line that moves to another part** is the session's to carry out with two contract calls and, where the other part is built, an open point; the page has no notice of its own for it.
- **A contract changed after its part is partly built** waits for her as a change to something she accepted; that it needs a further step is left to the session.
- **A turn that ends early**: where a session ends a turn before its plan's last task without a proposal that waits, one further turn starts by itself; if that one leaves the task as it was, the card says "not finished, and no session works on it", and a message from her starts the next turn.
- **Pausing** takes effect when the session next proposes something; a turn that runs is not cut short.
- **Contracts and shapes are no tasks of the project**: only a plan's rows are, so a line of the run card is a task in the card's words alone.
- **Real runs with subparts, with the real checks, and with builders reading a shape** were not made; the plan check's new question on contract lines was not tried on a model.
- Not looked at on a phone's width.

## Planning chats and what a part needs: what is there

Built on 2026-12-03 from her reaction to the planning that ran in the project's chat, a mock she saw in the conversation, and her go; her words are under "The author's reactions".
What she settled: planning happens in chats of their own so that plans can be worked out at the same time and each session starts from the records with a clean context; what can be planned and built before what is explicit; and a dependency says what it needs of the other.
The rest is the agent's choice.

### What is built

- **Needs** (`shared/planCalls.ts`, `shared/plans.ts`, `server/chats/needs.ts`): a part names the parts it needs something of, and a row of a plan the rows and parts, each with what it needs.
  "contract": only what the other promises, so its own contract and plan wait for the other's contract to have its go.
  "shape": its code has to fit the other's, so its shape of the code waits for the other's.
  "built": its building waits until the other is built.
  Each includes the ones before it, and a ring of needs is refused.
  The session writes a part's needs with the roadmap and a row's with the plan.
  A plan written before this said only which rows a row comes after; that is read as "built".
- **What waits** shows on the roadmap, on a plan's rows, and in a plan's chat: one line "Needs …", and one chip for each stage that something holds back, such as "Shape of the code waits for the shape of the code of …" (`web/screens/run/Needs.tsx`).
- **A chat for each plan** (`server/chats/log.ts`, `web/screens/chat/PlanningHead.tsx`): the plan of a part and of each subpart is worked out in a chat of its own, at `/chat/<project>/planning/<part>`.
  The chats of a project share one list of entries, so records, points, and plans are read as before; an entry carries the plan whose chat it is in.
  Each such chat has a session of its own, which reads the planning instructions (`SESSION-PLAN.md`) after the general ones, is handed the plan's contract, the records it may build, and the contracts and shapes of what it needs, and cannot read the project's chat.
  Its answers to her points, its proposals, and her messages stay in that chat.
  The project's chat keeps the roadmap, says in one line where each part's planning is, and refuses the planning calls; a planning chat refuses the roadmap's calls.
- **Running at the same time** (`server/chats/desk.ts`): a plan's chat starts a turn by itself when its next task is held back by nothing: at "Plan this part", after a go that something else waited for, and when another turn ends.
  A subpart's planning starts once the plan above it has its go.
  Up to three sessions work at once across all chats; a fourth waits for one to end.
  One set of answers to points of several chats goes to each chat.
- **A point that waited for its part's plan** is asked in that plan's chat once the plan is started.

### What was played, and what it showed

On a scratch server with the made-up project "Seed shelf" and a real session, the checks answered by a stand-in that finds nothing.
Three parts: the second needs the shape of the first, the third the contract of the first.

1. All three plans were started at once: only the first chat worked, since the other two waited for its contract.
2. After her go for that contract the three chats worked at the same time: the first planned itself through, with its plan and shape decided by the session, while the second asked one point and the third wrote its contract and waited for the answer to the point that had waited for its plan.
3. One set of answers to both points started both chats again side by side; the second planned itself through, with a shape that uses the first part's file, and the third asked a further point.
4. A made-up list of entries checked the three kinds of need: a plan whose need is "shape" worked out its contract and plan and then held its shape until the other shape had its go.

Found while playing, and fixed:
- The roadmap's strip for the project's chat showed the last message of a planning chat.
- The line in the project's chat said "no session works on it" for a planning that waited for her answer; it says how many points wait.
- A planning session kept the project chat's list of what is still to ask; that list is the project chat's alone.

### Not built, and open

- **Built, not yet seen working**: a step that needs only the shape of another part can be built before that part is, and what its "Done when" says cannot be checked until then; no state says so.
- **Needing something built before planning** has no kind: what another part turns out to be cannot hold a plan back.
- **Two shapes that name the same file** with no need between them are not found by a check.
- **The check of the roadmap** does not read the needs, and nothing asks whether a need is missing.
- **Changing a need on the page**: only the session changes needs, in the project's chat for parts and in a plan's chat for rows.
- **The roadmap is not told** when a planning chat finds that the parts should change; the session says so in its reply for her to take to the project's chat.
- **Going back** is only in the project's chat, and takes every planning chat back with it; a planning chat has no going back of its own.
- **Waiting** lists a proposal of a planning chat, and its link still leads to the project's chat.
- **A restart** does not start the plans that could go on; a message in the plan's chat does.
- **Subparts with a real session**, more than three plans at once, and builders were not played.
- Not looked at on a phone's width.

## The design from the talk of 2026-12-03

What the author and the agent settled in a talk and in sketches; the reactions are at the end of this file.
Nothing of it is built until a section below says so.

- **A plan's page.** Each plan has a page of its own, linked from the roadmap, its planning chat, and the Waiting page.
  The chat is where she talks; the page is where she reads and gives the go.
  What waits for her is a box at the top with its buttons, and the same box says what a session is doing while one runs.
  Below: the contract with a mark on each line, the rows with the lines each works on, the shape of the code, questions and decisions as one list with who decided, and earlier runs she kept.
- **A row and a contract line.** A row names each line it works on, and which part of it where it is only a part.
  A line is met when all its rows are built.
  The plan check finds a line no row works on, and a line whose named parts do not add up.
- **What a planning session reports.** What it read, and for each decision the ways it considered and dropped.
- **Her say in details.** Each plan opens with a list of the detail questions the session sees, each under an area.
  An area is set to hers or the session's for a project; the list arrives sorted by that, and she moves single questions.
  Hers are talked through before the plan is written and end as records; the session's become decisions she can overturn.
- **A build's page.** Live lines for what a builder reads, writes, and runs, grouped by checkpoint, with each check, finding, and answer.
  The result is data: what exists and how to see it, the checks with what each read, the changes against the shape, the builder's choices with the ways it dropped, and what nobody ran.
  A choice in an area of hers waits for her with "Keep it" or "Send back with a note".
- **Checkpoints.** A builder reports that the tests of one thing of the shape are written, that the thing is written, and that the step is done; it adds its own for what the shape did not foresee.
  At a checkpoint lodge runs the tests itself.
- **What is checked.** Seventeen things in five groups: against what was agreed, against earlier work, against rules for code, about the tests, and about what the builder did and chose.
  Seven need no model and run at every checkpoint.
  When a check that needs a model runs is a setting; it starts with the tests judged once they are written and the rest at the end of the step.
  A finding goes back to the builder once, and what is left waits for her.
  A record or an answer of hers wins over a rule for code, and the clash is shown to her.
  Each build shows what its judges cost as a share of the build.
- **Rules for code.** Entries like the writing rules, each a sentence with a why, under architecture, workflow, or how code is written; a set for all projects and a project's own.
  A planner gets the architecture rules, a builder all of them.
  An answer of hers to a detail question can be kept as a rule.
- **Settings.** Provider, model, and effort for the project's chat, planning, building, and each check; her areas; the rules for code; and every check with when it runs.
  What says how a run is done follows one chain: her setting on a row, the planner's suggestion, the part above, the project, all projects.
  A rule for code holds or not for the project only.
  Every run keeps what it ran with: settings, rules, and the version of lodge's instructions.
- **Git.** A commit per step on a branch for the part, each part in a working copy of its own.
  lodge merges a part once its last step has passed and has her go; an agent merges where git reports a conflict, as a build with the same checks.
  lodge never pushes.
- **Taking back.** Every entry that did something can be taken back, with what was built on it, and a planning chat and a build's page can be rewound.
  She chooses whether a run that was taken back is kept or discarded, and a kept one can be discarded later.
  Kept runs of one step or plan can be compared.
  "Run again" takes back and starts anew, with another setting if she gives one.
- **Seeing what was built.** A row's "Shows" is tests, a command with its output, or something to look at with the steps to follow.
  A project has a command and an address to start it, set by a builder and changeable by her, and lodge starts it from the build's page.
- **The agent's four points.** A step built against a shape only is "Built against a stand-in" until the other part is built and its tests ran against it.
  Needs get a kind for a part that can only be planned once another is built, can be changed on the page, and are read by the roadmap check.
  A planning session can pass a finding to the roadmap, plans go on after a restart, and the Waiting page links a planning chat's proposal to that chat.
  A shape that names a file of another shape must mark it as changed and need that shape.

- **The shape of the code as a list, a map, and paths.** The shape shows three ways that share one selection: a list by file, a map of files as boxes with their names and a line from each name to what it uses, and for each line of the contract the path it runs from an entry through the names.
  The planner reports for each name its kind, what it uses, and whether it is new, changed, or there already, and for the shape the entries (an endpoint, a command, a click, a timer, a test) and the things outside the code.
  A data structure shows its fields, and a line to it says that a name takes or returns it.
  Names of another part's shape and things outside stand at the edge.
  A large shape folds to one box for each file, a name that most others use hides its lines until it is picked, and a line that runs backwards is marked.
  A path branches where a line of the contract has an error case.
  A contract line whose path reaches no name and a name no path reaches are findings of the plan check and show on the map.
  A name or a line can be put into the chat box as a reference.
  Picking a step shows what it writes in each view.
  For a later round: the change against the accepted shape, the map as the progress of a build, and planned against built as a check.

- **One page with the chat in it.** A plan's page and a build's page hold their chat as a column at the right that folds away, and a narrow screen shows it as a tab.
  A name or a line picked on the page goes into that chat's box as a reference.
- **Data structures.** A field has a type and a line of what it holds, a structure says where it is stored, and a field whose type is another structure draws a line to it, dashed where it refers to it by number.
  Each structure is a card of its fields; which names take or return it shows in the map and by the selection, not on the card.
  In a changed structure a field says whether it is new, changed, or removed.
- **What opens first.** The list is always there, the map shows only where the shape has lines to draw, and a part that is mostly data opens on its data structures.
- **A plan of subparts** shows as cards with how far each is, lines for what one needs of another with the names that cross, and the parent's contract line by line with who carries each.
  The roadmap, a part, a subpart, and a shape are levels of one map that she steps into.
- **Laid out, not listed.** She wants as much as possible laid out visually, with lists kept for reading.
  On a plan's page: the trail from a record through a contract line, a step, and names to tests as one selection; steps as lanes by what they wait for; a decision beside the ways dropped; a strip for where the plan stands; questions as two columns, hers and the session's.
  On a build's page: what was written laid over the map (written, missing, not planned); tests by contract line; the loop as a timeline with what a finding sent back and what changed; the builder's choices as cards; a step's "Shows" as something to press.
  Across a project: what runs now as lanes for every session; what waits by what it holds up; the log as a timeline, and the tree of what goes with something before it is taken back; records as a map, and one record's way from her words; checks as a grid against checkpoints; how often each rule for code found something; where a setting comes from as a stack; git as lanes; two runs side by side; cost as bars.

## Pages for a plan and a build, and what is laid out: what is there

This section covers the pages built from the design above: a page for each plan, the shape of the code in several views, a page for each build, Running, Waiting, and the log as maps and lines in time, the records map, branches and merges, cost, and settings.
Thirteen pieces were built in parallel by agents, each on a scratch server with made-up projects, so no one has yet followed one piece of work from the chat through the plan, the build, and the cost to the merge.
A layout round followed at a 1770 by 900 viewport, which changed how the plan page, the shape views, the build page, the records map, branches and merges, cost, the log, and the settings stacks sit in the room.

### What is built

- **A plan's page** (`/chat/:project/planning/:of/plan`, `web/screens/planpage/`): one page for each plan, linked from the roadmap's part row, a subpart row, the planning chat's head, and the planning line in the project's chat.
  It holds the head with crumbs and a Part or Subpart tag, a box for what waits (the proposal with "Give the go", the open points, or what the session is doing with "Stop"), a strip of stages, the contract, the rows, the shape of the code, the questions and decisions, and what the session read.
  Anything without a go carries "Proposed".
  The chat of the plan stands beside the page as a column that folds to a strip; below 900 px the page and the chat are two tabs (`PageWithChat`).
- **Say something about this**: a button on each contract line, row, decision card, name of the shape, and item of the build page puts a reference into the chat box as chips, and a sent message begins with one line for each, such as `About contract line L2: “…”`.
  On the plan page the button shows only on hover or keyboard focus, and always on a touch screen; on the build page it still shows on every item.
- **Contract lines on rows**: a step names the contract lines it works on, and "only part" where it covers one in part.
  The plan check gives "No row works on this line."
  A picked line shows its trail (rows, paths, tests) and lights its rows in the lanes and the list.
- **The plan check once**: a box at the top lists every finding, tagged "Plain check" or "Model's reading", and each is linked to what it is about.
  A contract line, a row, a file, and a name carry a small "Plan check" mark that links back to the box.
  The plain checks run at the proposal of a plan and of a shape with or without a model, and send a proposal back once before they keep the findings on it.
  They find a line no row works on, a name no path reaches, unused data, and a file that another plan's shape makes and this shape does not mark as changed.
- **Steps as lanes**: the rows stand in columns by what they need, as cards with lines in a dash pattern for each kind of need (contract, shape, built), laid out by elkjs.
  The map is drawn only where a row needs another row or something outside, and its legend names only the kinds drawn.
  Needs of other plans stand in a box at the left edge, "Ready" or "Not there yet".
  A need of kind "It built, before planning" can be set on the page.
  A built step whose needed contract or shape is not built yet carries "Built against a stand-in".
- **Questions and decisions on the plan page**: detail questions stand in two columns, "Yours" and "The session's", with a move button and dragging between them, and "Confirm the list".
  Open points and decisions are cards that put the ways side by side, with the recommended one marked; "Take this" answers with one press, and "Take this instead" overturns a decision and says which way she takes.
  A point the session settled without her answer shows as a card marked so.
  A decision shows the ways not taken with why, and the rows it touches.
- **Settings for sessions** (`/settings/sessions`, `/projects/:project/settings/sessions`): the model and effort of a chat, a planning session, a builder, and the checks, set for all projects, a project, a plan, or a row, with the planner's suggestion for a row.
  A fold on a row not yet built says what it will be built with.
  "Where each setting comes from" shows a stack for each setting, nearest level first, with the level that holds framed; only settings set at some level show, and one line counts the rest.
  Areas of questions can be added, and each has an owner, her or the session.
  "Checks" has a timing select for each judged check.
  A tab "Rules for code" (`/settings/code`) lists ten made-up rules by kind, switches them for a project or for all, and adds one.
- **The shape of the code, as views** (`web/screens/shape/`): a list with a step filter, a map, data cards, paths, and, for a plan of subparts, a subparts view; one selection is shared by them.
  What opens first follows a rule: the subparts view where half the rows are subparts, else the data view where half the names are data, else paths where entries report uses, else the map where there are three lines, else the list.
  - The map has columns by what uses what, backward uses as dashed trunks, arrows, and lines to one row joined at a junction; a card with more than ten files or forty names folds.
  - Data cards draw "holds" lines, and a field "id of X" as a dashed line.
  - Paths show a column for each entry, with the names unreached and the entries that reach nothing.
  - The subparts view shows cards in stages with the names that cross between them, and "Who carries each line of the contract" with "Nobody carries this line" where a line has no carrier.
  - Names of another part read "Variety from Catalogue".
  - Changes since the accepted shape show as "New since its go", "Changed since its go", and "Taken out since its go", with a count line.
  - The shape page has its own address (`/chat/:project/planning/:of/plan/shape`) with a trail of plans to step in and out; beside a page that shows the shape, the chat's shape card is one link to the section.
  - Where the map is wider than the room, its files stand in bands under each other, each band laid out by elkjs, and a line between bands runs down a lane beside the files; the map shows at full size without controls at 1770, at 1280, and at 375.
- **Drawings in general** (`web/parts/layout/`, `web/parts/drawing/ZoomPan.tsx`): one wrapper around elkjs, run in a worker that the server serves, and one zoom part.
  A drawing that fits shows at full size from its left edge with no controls; a wider one has "Zoom in", "Zoom out", "Fit to the width", drag, a sideways wheel, and Ctrl or Cmd with the wheel.
- **A build's page** (`/board/:project/build/:step/:run`, `web/screens/build/`): the build page with the builder's chat as a column beside it, linked from a step row ("Follow the builder", then "How the build went").
  From the top it holds:
  - a line with branch, start, duration, and the share that judging cost;
  - a waiting box with the builder's question or the items for her, each with "Keep it" and "Send back with a note", in columns where there is room;
  - the result, with "Run it here" or "Start it" and "Stop it", and look results with "Open" and "Show" for addresses and files;
  - the plan's shape map with each name marked written, changed, not touched, or written but not planned, and the picked name beside it;
  - from a record to its tests, as columns with tests by contract line beside them, a line without a test reading "No test";
  - a grid of checks at each checkpoint, with the findings and each one's story, beside the builder's loop as a line in time with "Fix" bands that show the changed files and their diffs;
  - the builder's choices as cards, and the rules in use, with the ones cited by a finding as cards and the others folded to one line;
  - the changes, and "How it went";
  - a part that says nothing yet is left out and named in one fold.
  A clash of two checks shows side by side, with no ruling.
- **Checks and rules for builders** (`server/builds/checks/`): the builder's calls (`checkpoint`, `choice`, `result`, `starts-with`, `tests-with`) go to a journal.
  Without a model, lodge runs the tests at each checkpoint, the files against the shape, a limit of 300 lines, and the test-first order, and at the step the earlier tests, no change to an earlier step's test file, no command outside the folder, and the plan's shape against what was written.
  With a model, judges read the tests, the agreement with the plan, the earlier work, and the rules and choices.
  Findings go back once; what stands after the second round waits for her, with the same finding ID.
  A clash with her record and a choice she would notice go to her at once.
  Every rule in force is in the builder's brief, and planners get the architecture rules.
- **Running** (`/running`): lanes for the project's chat, each planning chat, and each part's builder, as bars in time with the session's calls in them.
  Amber bars are proposals and open points that wait for her; dashed bars are lanes held by another part, with a curve to it.
  A picked bar opens a panel with its calls, "Stop", "Give the go", or a link to answer.
  The window is an hour, six hours, a day, or a week, and idle lanes hide beyond eight lanes.
- **Waiting** (`/waiting`): "By what it holds up" (the default) shows each open contract, plan, or shape proposal with "Holds up N parts and M steps" and a tree of what follows from it; "By need" is the earlier list.
- **The log as a time line** (`/log/:project`): a strip of her entries and the sessions' with flags at the points she can go back to, a picked mark shows its changes with "Take back" and "Undo", and a flag has "Take back to here".
  The dialogue draws a tree of what goes before it asks keep or discard; "List" is the earlier view.
  The strip spans its box and opens at its end, and the names of its two rows stay in sight.
- **Taking back** (`web/screens/takeback/`): a "More" menu on a plan, a row, a build, a look, and a decision, a dialogue with what else goes and which branches are set back, and "Keep" or "Discard" of the old run.
  Earlier runs list "Bring back" and "Discard", asked twice.
  A planning chat can be rewound from one of her entries, and its records come back with it.
- **Records as a map** (`/records/:project/map`, "Show as a map" in the Records head): areas with a card for each record in a column at the left, contracts with their lines and open points in a column at the right, curves from a record to each line it backs, and a dashed curve from a replaced record to its replacement.
  Marks: a filled dot for built from, a hollow one for nothing built from it yet, "?" for an open point.
  Picking a record lights its chain, lines, and points; over forty records the areas fold.
  Each record view also shows the record's way, from her words through each change to what it backs now.
- **Branches and merges** (`/board/:project/git`, "Branches and merges" in the Overview head): a names column at the left and, to its right, the main line, a lane for each part with a dot for each commit, merges as curves into the main line, a stopped merge as a red cross, and kept runs as dashed side lanes.
  Under it stands a list of each lane's steps with "Try the merge again" and "Discard".
  A dot opens the step's changes.
  Each part has a branch of its own and a working copy, and parts build at once.
  The part merges into the folder's branch once every step is built and looked at; a conflict goes to a merging agent that works in the part's working copy and tries the merge again, and "The merging agent could not resolve it" shows its words where it cannot.
- **Cost** (`/board/:project/cost`, "Cost" in the Overview head): every run notes what it ran with, its tokens, and its dollars.
  The page shows the whole cost, "Judging was n% of the cost", and stacked bars by kind, by part, and by step, with a switch between cost and tokens.
  A step built more than once links to "Compare its n builds" (`/board/:project/cost/step/:step`), which sets two builds side by side with how each started, what it ran with, its cost, its findings, the files, and the diff between them.
  The bars take the room.

### What was played, and what it showed

Everything below was run on scratch servers with made-up projects, such as "Seed catalogue", "Lending", "Recipe box", and "Bird list".

1. **A plan's page**: with two parts, the first `propose` of a plan was sent back with an unworked line and the judge's finding, and the second went through with both notes.
   "Give the go" accepted the plan and the page updated without a reload.
   Calls with a line out of range, a line twice, an empty part, or a `plan-read` in the project's chat were refused.
2. **The page and its chat**: a plan with seven rows showed the strip, the lanes in three columns, the question columns, and the decision cards.
   Two references put in the box arrived in a sent message as two lines.
   A question moved between columns by its button and by drag.
   A plan with twenty rows made eleven columns, which scrolled sideways at desktop width and stacked at 375 px.
   "Take this instead" put the overturn and its message into the plan's chat.
   A plan check on a "Lending" plan gave seven findings, and a shape proposal was sent back once with two file findings and then kept.
3. **The shape views**: a seed library with four parts showed a 14-name map, folded 15 files, data cards, and paths that name a line as unserved and three names as unreached.
   A subparts view with four subparts and a five-line contract showed line 5 with no carrier.
   A render loop in the page grew a scratch server's memory without bound once; the cause was an import edited with a tab open, and later servers ran under a memory cap.
4. **The build page**: a hand-made build ran the tests, thing, and step checkpoints with a stand-in judge; the clash showed in the waiting box, and "Keep it", "Send back with a note", "Run it here", "Start it", and "Stop it" worked.
   Two real builds ran with small models, each in about a minute; judging was 34 and 47 per cent of the cost, and in the second the earlier-work judge kept a finding that the builder had answered.
   After the layout round the page was seen at 1770, 1280, and 375: map and trail at full size at 1770, both drawings and their side columns, the loop across the width, and no sideways scroll at 375.
   The builder's question no longer begins with "ASKS".
5. **Taking back and merging**: a stand-in builder made one commit for each step, two parts built at once, and a second merge stopped with a conflict and was aborted.
   Take back kept, bring back, run again with discard, a kept run refused after the step was built again, a whole planning taken back and brought back, and a planning chat rewound with her message back in the field were all seen.
   A merging agent with a stand-in resolved a conflict, and with a stand-in that says it cannot, left the conflict waiting.
   One real run resolved an add and add conflict by keeping one side's wording, and the part merged.
6. **Running and Waiting**: lanes for two projects, a builder's bar listing its calls, and "Give the go" taking effect and the dashed bar going away.
   Both pages fit at 375 with no sideways scroll.
7. **The log**: taking back an accepted contract drew its tree and kept it as an earlier run; "Take back to here" on a flag went back and the flag went away.
   After the layout round the marks span the strip and the names stay in sight at 375.
8. **The records map**: 43 records in 10 areas and four parts showed folded, opened, with a record picked, and with a contract line picked.
   After the layout round the map was 1510 by 641 at 1770 with short curves, and at 375 the contracts stand under the areas with no sideways scroll.
   The way of a replaced record, of the record that replaced it, and of a built record was seen.
9. **Branches and merges**: three lanes, a kept run, a merge, and a stopped merge; a dot opened its diff, "Try the merge again" merged, and "Discard" then "Discard for good" removed the side lane.
   After the layout round the drawing spans the width at 1770 and 1280 with the names clear of the lines, and at 375 it scrolls inside its track.
10. **Cost**: 31 seeded runs showed bars by kind, part, and step at desktop and 375, and two builds of a step side by side, one sent back and one taken back and run again on another model.
   The bars take the room at 1770.
11. **Settings**: a project value and an all-projects value each held in a stack, and pressing a level set the value and moved "Holds".
    With a real session, five detail questions came back with one in an added area, then two points with a recommendation and three decisions with ways not taken.
    The model and effort of that session were noted after each turn.

Found while playing, and fixed:
- A change before a record was written showed as a change since.
- The data view drew at scale 0, because its width was measured on the loading text.
- Two class names clashed (the rows' lanes with Running's, the legend with the branch lanes'), which squeezed the lanes and drew every legend item as a dot.
- Chips widened the chat column, and "Not there yet" was green.
- The plan check said the same finding in four places.

### One made-up project through the whole path

On a scratch server with a real session (Sonnet) and real builders (Haiku), on 2026-12-03 from 23:19 to 23:38: a made-up command-line tool for a street's tool shelf, the person's side clicked and typed on the page.
Three turns in the project's chat gave nine records and a roadmap of two parts.
The first part's planning chat listed seven detail questions, asked two points, and proposed a contract of five lines; after her go it decided three steps and the shape of the code itself, as she had told it to.
Three builders built the steps, one step twice after a choice was sent back with a note, and the part merged into the folder's main line.
The built tool works: its 13 tests pass, and adding a name that exists in another case is refused.
The whole cost was $2.68 in 98 runs, and judging was 88 to 90% of each build's cost.

Found, and fixed since:

1. A plan's page could not start a build, and did not say that the project had no folder; only the roadmap did.
   The box at the top now says how many steps are ready, or links to the project's settings for the folder.
2. The Waiting view read only the old workflow's tasks and unanswered proposals, so it listed "needs a go at mock" for a part planned in its chat, and none of the open points, detail questions, built steps waiting for a look, findings, or choices.
   It now lists those, each with its part and a link to the page whose box answers it (`server/waits/`).
3. A plan's open points showed three times (cards on the page, the chat, and a line in the box).
   The box carries the points and "Send answers"; the chat column and the cards point to it.
4. While the detail questions waited, no box said so, and the plan check listed every contract line as "No row works on this line." before any row existed.
5. A step marked for her look had "Accept the step" only on the roadmap.
   The build's page carries it in its box now.
6. After a send-back the page stayed on the earlier build without saying so.
   An earlier build says so at its top with a link, and the page follows to the new build.
7. The roadmap's column was about 530 px wide in a window of 1770 px, counted a step waiting for her look as not built, and said "· now" for a running builder.
8. The cost page gave judging against building ("804%") where a build's page gave its share of the cost ("89%"); both give the share now.
9. A step of two files gave "13 things wait for you", seven of them from the check of tests written before the code, each with its own "Keep it".
   Two or more findings of one check now stand in the box as one group, with "Keep all" and one note to send all of them back, and a fold with each finding and its own answer (`web/screens/build/waitGroups.ts`).
   A choice, a clash of two checks, and a rule against her say stay single.
   Seen on a build with three findings of one check; sending a group back was not run.
10. The check of tests written before the code said one fact up to three times (`server/builds/checks/plain.ts`).
    The step's checkpoint went over every thing again that had its own checkpoint; the check read only the current build, so a build after a send-back found no tests checkpoint for anything; and a thing's name was compared exactly, so "addTool" at a checkpoint did not count for "addTool(shelf, name)" in the shape, and tests and data things were asked for a checkpoint of their own.
    The step's checkpoint now reports only things with no checkpoint, the check reads the checkpoints of earlier builds of the step, a name counts without its brackets, and tests and data things need none.
    Found by reading the code and three findings of one build, since the run's data was gone; tried on five made-up builds, not in a real one.

Found, and open:

- Three lines "Settled without a record: “…”. Reopened with neutral wording." stand in the project's chat after the first turn.
- "Plan this part" lands in the project's chat with a line and two links, not on the plan's page.

Not run: the second part, subparts, a builder's question, a merge conflict, and taking back.
The fixes were seen on copies of the run cut back to each state, not in a second real run.

### Not built, and open

- **Taking back merged work** is refused with a message.
  A merge is often a fast-forward with no commit to revert, the folder's branch is merged into later parts before each step, and a revert writes to her own branch.
  The cheapest next step named is to record where the folder stood on the `merge` call and to allow taking back only the last merge while no other part has merged since.
- **Taking back a decision** takes back the whole contract, plan, or shape it is in; tasks made by a plan's go stay when the plan is taken back; a take-back of a plan-level thing keeps the planning session's conversation.
- **A rewind of a planning chat** leaves records that a session replaced or extended, and the answer lists those that stayed but the page does not show them yet.
- **Two checks that pull against each other**: the earlier-work judge asked for a step's new tests in an earlier step's test file, and the plain check forbids changing it; the judge kept the finding and it waited for her.
  A clash is found by text, a judged finding that names a test file of an earlier step.
  The page shows it side by side and does not rule on it.
- **A fix shows the step's whole diff** for each file, not one diff for each fix, since the journal keeps no file contents.
- **Builder bars** list only the start, the files written, and the outcome, since a builder's own calls are not in the chat's events; the build page's loop has them.
- **Twice on a page**: where something that waits for her shows in the box at the top and lower on the page, the box carries the buttons and fields, and the other place shows the thing and links to the box.
  That holds for the go on a plan's page (the chat's card keeps its buttons only where the chat stands on its own), the open points of a plan, the builder's question, a choice that waits, and a finding that waits.
  A contract says once above its lines that they come from the session, and the cost page has no colour legend, since the "By kind" bars carry the colours.
  A contract line no row works on is a finding of the plan check only once the plan has rows, and the line does not say it a second time.
  Still twice, and left for her to decide: the subparts (the rows map and the subparts view).
- **Where the side column goes** on the build page when the drawing takes the whole width: under the drawing, so the counts sit below the map.
- **Narrow widths**: a drawing wider than its room starts at full size at its left edge and is dragged or zoomed; the build page's map and trail were not seen that way at 1280 and 375.
  The shape map in bands was not tried with many files, and picking a line that runs between bands was not tried.
- **Not seen rendered**:
  - the "More" menu of a plan page (it holds a placeholder sentence), a subpart's own page, the shape section with files on the plan page, "Open the build" from a plan, and the running state with "Stop" on the plan page;
  - the Waiting page's "Open the plan";
  - "Run again" from the page, the decision menu, and the earlier runs of a project with several plans;
  - a look result's "Open" and "Show", Settings "Checks", and the builder chat sending;
  - the rules tab, and a row's stack in the settings fold (all made-up rows were built);
  - "Stop" on a live bar in Running, and a running turn in the chat column's head;
  - the records map's empty state, an area of twenty records unfolded, and a map of 100 records;
  - the branch lanes' empty state and a project with a stopped merge or a kept run after the layout round;
  - drag, the sideways wheel, Ctrl with the wheel, touch pinch, and keyboard use of the zoom buttons and of the hover button;
  - the shape map with keyboard use, "Say something about this" putting text into the box, and a real planner turn writing the new shape fields;
  - the "Nothing yet" fold opened, and a running build on the build page.
- **Not built**:
  - a planning session passing a finding to the roadmap, and plans that go on after a restart;
  - a change of `SayAbout` itself, so every page follows the quiet form (the build pages still show it on every item);
  - a line from column 1 to column 3 in the rows map runs round the cards only where ELK routes it, and plan-level needs are not drawn in the lanes;
  - a point settled without her answer is shown as a card, but its "Show the decision" link points at the chat entry and not at the card;
  - the sent message shows its reference lines as plain text, with no chip in the chat;
  - the reference button does not switch the narrow-screen tab when the chat card's link scrolls to the shape.
- **Open choices**:
  - a first-written record is "Not kept" where no chat of the project wrote it;
  - the records map and the branch lanes read once when the page opens and do not poll;
  - the main line shows only what lodge merged, not commits she made on the folder's branch;
  - chat and planning turns and checks of what a session wrote are noted only from now on, and the merging agent's resolution is checked for markers and tests but not judged by a model;
  - line notes show only while a plan's proposal is asked (the plain check's findings stay live on the page);
  - the plain "no row works on this line" finding needs a plan judge or the plain check to run at the proposal.

## A talk before each task: what is there

Before the contract, before the rows, and before the shape of the code, the plan's session and a second session talk through what is open.
It takes the place of the list of detail questions that she sorted before the contract.

### Steps

1. Start the prototype with a real session, and plan a part from the roadmap.
2. Open the plan's page: the section "Talks" shows the talk before the contract as it grows.
3. Read "Questions for you" and "Assumed for you", and press "Say something about this" on a card to answer it in the planning chat.
4. Write in the planning chat while the talk runs: what she writes is then the answer in place of the second session's.
5. Press "Answer yourself" to have every matter wait for her, and "Let a session answer" to hand the seat back.
6. On a plan that still has an unconfirmed list of detail questions, press "Dismiss the list and talk it through" under "Questions and decisions".

### What is built

- **Two sessions.** The plan's session frames: it draws a map of areas, each defined by the things that belong to it, lays out one matter or a group of up to four, and asks.
  A session in her seat answers, and looks things up on the web where an answer rests on how something is done outside the project.
  The talk has no number of turns: it ends when the framing session's list of what is still to ask is empty.
- **Per task.** Each talk keeps to its task, and sets aside what belongs to a later one, which the note of that later talk then lists.
  A contract, a plan, or a shape of the code is refused before its talk is done.
- **What reaches her.** A question for her is one sentence with what the sessions do until she answers, and it does not stop the talk.
  What assumes her answer is marked and reopened when she answers otherwise.
  What is hers but cheap to undo is settled as an assumption she can overturn, with the way not taken.
  An assumption never narrows what a record or a contract line promises: that is a question.
- **A check beside each answer** reads what the framing session's turn settled and asked against the rules, and its findings go to the framing session with the answer.
- **A read before a talk ends** holds the whole talk against the records of this part and of the parts that rely on it, and sends the session back to the talk with what it did not ask, twice at most.
- **Her seat.** She can write in the plan's chat at any time, during a talk or after it, and choose to answer every matter herself.
- **The rules** of the talk are one text, `TALK-RULES.md`, read by both sessions and both checks.
- **On the plan's page**, "Talks" has one tab for each task, the cards of what is hers, the areas as cards with what was settled in each, what is set aside, and each exchange with its check findings.
  The section that waits for her go says how many questions and assumptions its talk left.
- **In the plan's chat**, each thing a talk does stands as a line with a label that says who spoke or what happened (`web/screens/chat/talkLines.ts`, `web/screens/chat/TalkLine.tsx`).
  A heading starts each talk and another ends it.
  The planning session's turn and the answer from her seat show their first lines and open in place.
  What was settled, asked, set aside, and taken back is listed in full, things of one kind that follow each other in one line; a thing settled or asked again is marked "Changed".
  The findings of a check or a review open under their count.
  The labels went through the text judge: 15 strings, 5 findings, 4 changed; the count noun "things" went, and "turn" stays as on the plan's page.

### What was played, and what it showed

The design was first tried as scripts outside the prototype, on a copy of a real plan read without writing to it.
One talk through all four tasks took 18 min 55 s and left 58 settled things and 11 questions, which was too much before a contract.
Per task it took 6 min 49 s before the contract, 4 min 21 s before the rows, and 20 min 15 s before the shape.
For the shape four ways were compared: the talk in one piece, in three waves of parallel talks (22 min 49 s, and two of four questions about a narrowed contract line lost), one draft with a review (5 min 41 s, five of six questions lost), and a mix of an open talk on the shared structures with one whole row laid out per turn and independent rows laid out at once (11 min 55 s, no such question lost).

In the prototype, on a copy of the same plan with real sessions:

1. The first run ended after one exchange, and a turn of the framing session started by itself while the seat was answering.
   The framing session now sends its list of what is still to ask with each matter, and no turn starts by itself while a matter waits for an answer.
2. The second run also ended after one exchange: the session had read only the part's own record.
   Its note now names the other parts with the records each rests on, and the read before a talk ends was added.
3. The third run took 3 min 8 s: four exchanges, two reads that sent the session back, four questions for her, one assumption, and a contract of eight lines proposed.
4. An answer written in the planning chat to one of the four questions was taken up: the question counted as answered, the line changed, and the contract was proposed again.
5. A text judge on Sonnet read the 83 new strings against `UI-TEXT.md` and had 22 findings.
   Nineteen were changed, and three wordings stay: "in your seat", "check", and "rows".

### Not built, and open

- **The mix for the shape** is in the rules as one whole row per turn, but rows that do not need each other are not laid out by separate sessions at once.
- **Changing the rules on a page**: she reads and changes `TALK-RULES.md` as a file.
- **A go after her own talk** does not yet start the next task from the changed result by itself where the session had given its own go.
- **A decision noted with `decide` and a thing settled in a talk** are two lists, on two sections of the page.
- **Subparts** have their own talks by the same code, which no run has shown.
- The seat reads the project from a brief the server writes for it, and has no tool to read records or the project's folder itself.
- The talks before the rows and before the shape were run as scripts only, not in the prototype.
- Not seen in a browser: a talk while it runs, the tabs of a second and third talk, and "Answer yourself".

## Rounds of a part, and a rework beside the features: what is there

A built part can be taken up again for a new round, and a project can have a rework of its code beside the roadmap of its features.
Both are read from the chat's list as before: a list without the new calls reads exactly as it did.

### What is built

- **A round** starts with the call `part-again` in the part's planning chat, from "Start a new round of this part" on the roadmap or on the plan's page, or from the project's session.
  The plan's contract starts as the built one, its talks start anew with what earlier rounds settled shown as given, and its rows and shape of the code cover only the difference (`shared/rounds.ts`, `shared/plans.ts`, `shared/talk.ts`).
  Each line of a later round is marked unchanged, changed, or new against the built contract; a changed line names the built line in `was`, and built lines the round leaves out are shown as taken out.
  The plan's page shows the round, the start of a further one once it is built, and each earlier round folded with its contract and when it was built (`web/screens/planpage/RoundBox.tsx`); the roadmap marks a part from round 2 with "Round 2".
- **A rework** is named by the project's session with `roadmap-new` after it read the code, its stages are parts with `roadmap` set to the rework, and one `propose` of `roadmap` with the rework as `value` asks for the go (`shared/roadmaps.ts`, `server/chats/rounds.ts`).
  A project has one rework at a time.
  A stage's contract shows the given line "All contracts of the features still hold." above its own lines, and the rework's head lists the contracts of the features as its fixed checks.
- **The hold.** From the go until each stage is built or dropped, starting a build of a feature is refused with the reason, and the places where a build would start say so; planning goes on (`server/builds/desk.ts`, `Planning.heldBy` in `shared/plans.ts`).
  The hold lifts by itself once the last stage is built or dropped.
- **The roadmap page** has a switch between the roadmaps, shown only where there are two or more, so a project with features alone looks as before.
  The card beside the project's chat shows the roadmap the chat works on: the one a proposal waits for, else the one the session last named a part of.
- **The sessions' instructions** say when a wish is a new round, a new part, or a rework (`SESSION-CHAT.md`, "Rounds and reworks"; `SESSION-PLAN.md`, "A later round" and "A stage of a rework").

### What was played, and what it showed

No session ran: every run was a script without a model, against a made-up project.
1. A part was planned and built, taken up again, given a contract of one unchanged, one changed, and one new line, planned and built again; the earlier round stayed with its two rows and its built time.
2. A rework was named, a second one refused while the first was open, its stage proposed and accepted, and a build of a feature refused with the hold's reason, with and without a named step; once the stage was built the hold lifted.
3. The plans, contracts, holds, runs, talks, and roadmaps of a list of 60 events without the new calls were read by this branch and by the commit before it, and came out the same.
4. A text judge on Sonnet read the 44 new strings against `UI-TEXT.md` and had 21 findings.
   Sixteen were changed in whole or in part; "your go" stays as elsewhere on the page, the counts are already singular for one, a failed request already shows what did not happen before the server's reason, and wordings the features' roadmap had before stay.

### Not built, and open

- A step of a held feature is refused with the reason when the coordinator starts it.
- A rework is not taken up again as a whole: each stage is a part and has its rounds.
- Not seen in a browser: any of it.

## A review of the code, its tests, and how builds run commands: what is there

The whole prototype was reviewed by two kinds of reviewer, each finding checked by another one, and the 38 findings ranked high were fixed in two rounds, each followed by a recheck.
The fixes came with tests, and settled code got tests beyond the findings.

### What is built

- **Tests**: `test/<area>/*.test.ts`, run with `bun test proto/test` from `ts/`, and as a part of `bun run proto:check`.
  They take under two seconds together: no server, no session, no model call, no waiting on a clock, and Git only in a temporary folder with an empty configuration.
- **Requests**: an operation is refused before anything runs where the request comes from another website or its body is not JSON, and a file is read only where no link on the way leads out of the project's folder.
- **Chats**: a rename moves a project's rows and its chat in one step or not at all, and a write that arrives during a change to the project waits or is refused.
- **Builds and take-back**: an answer, a stop, or a send-back names the build the page showed and is refused where a newer one stands; a take-back names what it showed and is refused where that changed; a take-back that fails halfway puts the branches back; a build that finishes saving during a take-back merges and starts the next step afterwards.
- **How builds run commands**: before a build runs a command it has not run before, or uses a Git repository, it asks, with the command or the folder shown and three answers: this once, always in this project, or every command in this project without asking.
  The request stands on the build's page, in the project's Settings, and in the list of what waits for the author.
  Settings has "Command approval" ("Ask me before a build runs a new command" or "Builds run every command without asking") and "Build sandbox", each for all projects with a value of its own per project, and the list of what was approved with a button to remove each.
  A new project asks.
- **The sandbox**: build commands run through Bubblewrap with no network, a private temporary folder, and writes only in the build's working copy; the tools on the server's path outside the system folders are readable there, so a Bun installed for one user is found.
  A start command keeps the network, so the browser reaches the address the build's page shows.
  Where the sandbox cannot start, the build asks whether to run this project's commands without it or to keep it on.
- **For sessions**: the tool `chat-parts` gives the parts of every roadmap with ID, name, how each stands, how far its planning is, and the lines of its contract.
- **In a chat**: which model a turn ran with is said once, and again only where the model or the effort changes.

### What was checked

- The gate and 193 tests pass, also in a random order.
- A real `bun test` ran inside the sandbox on a made-up folder: it passed, could not reach the network, and saw no file outside the folder.
- The tool for the parts answered for a made-up project with three parts on two roadmaps.
- Settings was seen in a browser at 1500 px.
- The new strings went through the text judge: about 92 strings, 32 findings, all but those read only by programs changed.

### Not built, and open

- Not checked: a real session's build going through approval and sandbox, the request on the build's page and in the waiting list in a browser, a start command reached from the browser, and reading files on macOS.
- Left from the second recheck, ranked high: the agent that resolves a merge conflict can wait for an approval while a take-back resets its working copy; two projects on one folder share approvals and trust; a take-back that fails halfway does not put back an unfinished merge.
- Left partly fixed: a take-back's chat entry is not confirmed as saved before the saved branch heads are dropped; the older dialogue on the log and a step's Stop on the plan board do not yet name what the page showed; a test command with quoted arguments cannot be narrowed to single files.
- A local program can still post to the prototype as a session: the session tools have no credentials of their own.
- 137 findings ranked medium and 88 ranked low were not taken up.

## Terms: what is there

A term records a word that means something particular in the project, what it means there, and its context (d-1rg1sw, d-apew76, entry s-yvp3pf).

### What is built

- A session records a term during its turn with `term` (`word`, `means`, `from`, `area`, `replaces`), as it records points and decisions with `add`, and reads them with `chat-terms` (`server/chats/termCalls.ts`, `server/chats/termRead.ts`).
- A term is in use as soon as the session records it; the author's approval only makes it read as hers.
- The chat shows each term as a line: "Defined the term ...", "You changed what ... means", "You approved what ... means".
- Records has a Terms tab: each term with its meaning, where it comes from as links to the records and messages, who settled it and when, its earlier meanings, and the records that use it, with "Change the meaning", "Approve the meaning", and "Remove the term" (`web/screens/records/TermList.tsx`, `TermPage.tsx`, `termSources.ts`).
- The first use of a term is underlined with dots in contracts, record pages, and the statements of the Specification and Decisions lists, with its meaning on hover (`web/parts/term/TermText.tsx`, `shared/terms.ts`).
- The server refuses a second current term with the same word (ignoring case, spacing, and a plural "s"), a word without a letter or shorter than two characters, and a `from` that names nothing visible in the chat.

### What was checked

- On a copy of her project's chat at 1500 px with two made-up terms: the Terms tab, a term page, the underline and hover on contract lines and on an area's entries, and changing a meaning, after which the page shows the new meaning, "Changed by you", and the earlier one.
- Not checked: a real session recording a term in a turn.

### Not built, and open

- A hyphen counts as part of a word, so "seed-shelf" is not a use of "shelf"; "shelves" is not a use of "shelf".
- Two terms of equal length at one place are decided by the order they were recorded in.
- A session cannot withdraw a term it recorded; the author removes it on the term's page.

## Building in a chat of its own, with a coordinator: what is there

Built on her decisions d-7cpxa4, d-dcvcsf, and d-6beqnh.
Planning ends with her approval of a plan; building is a stage after it, in the build chat of that plan.

- **The build thread** (`shared/building.ts`): `build:<of>` in the project's chat file, beside the planning thread `<of>`.
  It exists once the plan's steps have her approval, and counts as started when she presses "Start building" (`chat-build-start` puts `build-begin`); the button goes once a builder ran, and is off while the shape of the code is not finished.
  Its session is the coordinator, which reads `BUILD-CHAT.md` alone and runs with the model of the new session kind "Build coordinator" (`session.coordinator.*`).
- **The coordinator's tools** (`server/chats/buildTools.ts`, `buildCalls.ts`): `build-steps`, `build-step`, `build-answer`, `build-accept`, and `build-pass`, which gives a builder's question to her.
  It asks her with `talk-ask` (cards with ways and an assumed one, without `of` and `task`; her answer is `chat-talk-answer`) and records its own decisions with `add`.
  `build-answer` also sends back a step that waits for a look or whose builder failed.
  Planning and project tools are refused in a build thread, and the coordinator's tools in any other.
  Its answer to a builder is a `build-back` by "session", its acceptance a `step-ok` by "session" with its reason; the step's runs, the next builder's brief, and the builder's chat say "The coordinator wrote" and "The coordinator said the step is right".
  A start waits for the part's builder that ended last to finish its commit and merge; a merge that stopped is told in `build-steps` and in the turn's note.
- **Waking** (`shared/buildWake.ts`): a builder that ended (built, asks, failed), a stop of one step by her, and her look start a turn of a started build, with a note of what happened; while a turn runs the note waits and one turn follows.
  Her sending back is told in the next note and starts nothing; "Stop building" (`build-stop` with `all`), a start that failed (`unstarted`), and what she took back start nothing.
- **Without her**: the setting `build.without` ("off" or "on"; all projects, then the project, nearest wins) in the build page's head and in the build settings.
  On, commands run without asking (as `build.commands` "all"), `talk-ask` is refused with the words to take the assumed way and record it with `add`, and the coordinator accepts looks.
  Off, `build-accept` is refused with words that say the step waits for her look, and `build-pass` is refused where it is on.
- **Pages**: `/chat/:project/building/:of` (`web/screens/building/`) with the steps and the coordinator's chat; the plan page says the plan is approved and links to it; the roadmap's chip reads "Planned, not built", "Building: 1 of 3 steps built", or "Built", with "waits for your answer" or "your look" (not the look where the build runs without her); a step whose builder asks says "The coordinator answers" until it passed the question on, and the plan page's strip ends with one stage "Build" that links to the build page.
- **Removed**: "Start building" and "Build this step" on the plan, `build-start`, and the automatic chain after a step.
  She still sends back, accepts, and stops on a step's own page; `build-stop` with `of` stops every builder of a plan.
- **Waiting**: a builder's question is listed only once the coordinator passed it on, a look only where the build does not run without her, and a card of the build chat is listed as "Question from the build".
- **Checked**: a review, a fix round, and a recheck (0 blocking, 0 important left); the build page, the plan page's strip, and the plan's approved line seen at 1500 px on a copy of her project's chat without live sessions.
- **Not done**: no real session ran the coordinator, so the line that the build waits for the shape of the code, which shows only with live sessions, was not seen; the plan board in the task page and the roadmap's step rows do not know who holds a builder's question (they say "The builder asks"; the plan page does know).

## The plan page: reading it, and what waits: what is there

From a review of the plan page of a copy of her project at 1500 and 1280 px.

- **Her approval comes first** (`web/screens/planpage/WaitGo.tsx`, `WaitBox.tsx`, `PlanPage.tsx`): where a contract, a plan, or a shape of the code waits, a head above the box of what waits says "The plan waits for your approval" (or the contract, or the shape of the code) with "Approve", "Not now" (a plan only; a shape or a contract has no decline), and "Talk about it in the chat".
  It stays at the top of the page's scroll; the chat's "Answer at the top of the page" leads to it (`WAIT_HEAD`).
  The box under it holds why she is asked ("You are asked because the check found something the session did not fix", or "… because it changes something you accepted"), the proposal's text, the talk's questions, and the open points (`WAIT_BOX`).
  Jumps inside the page land below the head (`scroll-padding-top` on the page).
- **A step says what holds it** (`web/screens/plan/stepWaits.ts`): "Waits for earlier steps" only where a step it needs is not built, "Proposed" where its plan or contract waits for approval, then "Waits for the contract" and "Waits for the shape of the code"; a step whose builder asks says "The coordinator answers" or "Needs your answer" on the plan page.
- **The step map fits its width** on load and on resize (`ZoomPan` with `fitted`); zoom and dragging still work, and "Fit to the width" returns to following the width.
- **Words**: "step" in place of "row" in what she reads, in the planning talk's rules (`TALK-RULES.md`, with its headings in `server/talk/rules.ts`), and in the notes the session is given; step cards in the chat have the title across and the tags below; status badges are in the page's font; "Mark what works on this line" shows on hover or focus; a step's model and effort are one line, "Built with …", with "Change how it is built" opening them.
- **A check's rule by number** ("rule 4a") opens the rule's own words under the line (`web/screens/talk/RuleCites.tsx`, from `TALK-RULES.md`).
- **The build chat's leftovers**: the coordinator's start waits for a running merge; "Start building" goes once the coordinator has had a turn; a stopped merge of a subpart's plan shows on the build page; an answered card leaves the waiting list; each action of the build page has its own error text; `desk.ts`, `main.ts`, and `turns.ts` are below their size before the build chat; `BUILD-CHAT.md` says "the author" throughout.
- **Checked**: tests for the step words, the heading, the rule parsing, the merge wait, and the build head's functions; a review and a text judge, whose findings are fixed except the ones named here; the page seen at 1500 px on a copy of her project (the head stays in view, the map fits, step 1 says "Waits for the shape of the code").
- **Not done**: `SESSION-PLAN.md` still says "row" 21 times, so sessions keep writing it (after both branches merge); the chat column's step cards, the hover marks, and the jumps below the head were not seen after the last fix round; "Start building" cannot be pressed again after a first turn that failed to start (she writes in the chat); the plan board in the task page and the roadmap do not know who holds a builder's question; `toolList.ts` is still above its old size (the shape builder's file).

## The shape of the code as code: what is there

Built on her decision d-sbner1 (entry s-5g5ak3): the shape shows each file with its names as stubs, and a name that another step or plan uses has a signature in a neutral form that each project writes in its language.
Replaces the Data view, the Paths view, and the file list under the views of the page.

- **Type terms** (`shared/shapeTerms.ts`): `text`, `number`, `yes or no`, `date`, a name, `list of Seed`, `map of text to Seed`, `id of Seed`, and any of them followed by `, or none` parse (the words of programming languages, such as `string` and `int`, are taken too) into a term; the refusal names the bad part ("“seed list” is not a type: …", "“Seed or none” is not a type: write “Seed, or none”").
  `list of Seed, or none` is a list that may be missing; a list of things that may be missing is not expressible.
  A field's `type` stays the text it was written as and is parsed when shown, so shapes written before still read; a field type that does not parse shows as written.
- **Signatures** (`signature` on a thing in `shared/shapeTypes.ts`, parsed in `server/chats/shapeSignature.ts`, in the `shape` tool in `server/chats/shapeTools.ts`): `params` (`name`, `type`), `returns`, `fails` (names), `later`, and `written`.
  Stored as terms; a type that does not parse refuses the call, naming the thing, the parameter, and the part.
  `SESSION-PLAN.md` says when to write one, with an example; `BUILD-SESSION.md` says to build such a name to its signature and to ask the author where that cannot be done; the builder's brief (`server/builds/briefs.ts`) gives each of the step's names with a signature its signature in plain words, and the signatures of the names of other steps that it uses.
- **Which names need one** (`shared/shapeShared.ts`): a name is shared where a name of another step uses, takes, or returns it (both steps known), or where another plan's shape names it as `<plan ID>:path:name`; data structures and tables never need one, their fields are their signature.
  `shared/planCheck.ts` has four findings on a shape that is still being written (none once it is accepted): a shared name with no signature, a name with a signature that no other step or plan uses, a type in a signature that names nothing, and a name of another plan's shape that this shape uses without a signature (skipped once that plan's shape is accepted).
- **Projection** (`shared/shapeCode.ts`): a signature or a data structure as lines of pieces in TypeScript, Kotlin, or plain words; a type name that the shape defines is a piece that links.
  `Result<T, E>` and `Promise<T>` (TypeScript) and `Result<T>` and `suspend` (Kotlin) are the language's own templates; a template with `T` wraps the result, `E` stands for the failure names, and a `later` template without `T` is a word before the function.
  Where a failure template has no `E`, a comment line names the failures.
  `id of Seed` is `SeedId`, a name that nothing defines (the link goes to `Seed`); `number` is `number` in TypeScript and `Double` in Kotlin; `date` is `Date` and `LocalDate`.
- **Settings** (`code.language`, `code.fails`, `code.later` in `server/settings/desk.ts`; the page is `/settings/code`, section "How the shape of the code is written", `web/screens/codeRules/CodeStyleSettings.tsx`): for all projects and for one project, nearest wins; the language is TypeScript where nothing says.
  A template that is not usable (a failure template without `T`) is refused when saved.
  A template saved above the level that sets the language belongs to another language, so it is not used.
  They are not listed in the session settings' stacks.
- **The page** (`web/screens/shape/code/`): Views "Subparts" (where there are subparts), "Code", and "Map".
  Code is an editor's layout: at the left a select for the step (so its rows no longer wrap) over a tree of the files with folders that fold and New or Changed on each file; tabs for the opened files; at the right each name under its doc comment (what it is for, and "Step 2, lines 7 and 8 of the contract"), then its stub, with a comment line "Stored in …" for a data structure that is kept; New or Changed is a bar in the gutter beside the name (after an approval, only what changed since it) with a legend, and the bar is also the button that selects the name.
  A type name links to where it is defined (opens the file and scrolls to it); "Where paths start" is a list above the code with one line per entry, "label: names", the names linking; "Plain words" in the head switches this page to plain words; a name with no signature is its name as written, with its parameters, under its doc comment and a comment line of what it takes, returns, and uses, the types linking; `written` shows under the stub as the session wrote it.
  A link of the plan check to a file (`#shape-<plan>-file-<path>`) opens that file's tab; picking a name on the Map opens its file.
- **Approval**: where the shape waits for her approval, "Approve" and a link to talk about it in the planning chat stand in the head of the shape's page (`web/screens/shape/ShapeApproval.tsx`), through `answerProposal`, and the proposal is the one the plan page carries (`carriedBy`).
- **Title**: the tab says "Shape of the code of “…”".
- **Map**: a file's box is as wide as its path (the paths "check-puzzle…" were cut at 300 px); the Map has no line that ends in empty space, since a line is drawn only between two boxes (the dangling dashed line was the Data view's).
- **Removed**: the Data view (`data/`), the Paths view and its card (`ShapePaths.tsx`; `shared/shapePaths.ts` stays for the lines of the contract that light names and for the plan check), the file list, and the step list (`StepFilter.tsx`).
- **Checked**: `bun run proto:check`; the new pure functions have tests (`test/shared/shapeTerms`, `shapeShared`, `shapeCode`, `shapeViews`, `shapeMapBoxes`, `test/chats/shapeSignature`, `test/rest/settings/codeStyle`, `test/web/shapeCode`, `shapeApproval`).
- **Fix round after review**: the findings of the three reviews (signature checks only for a shape still being written, the brief, the head's approval, the stub's name, takes, returns, and uses, the start list, the text judge's 47 strings) are fixed except what is listed under not done.
- **Not seen**: no server was started for this round, so the page was not looked at in a browser: the layout at 1280 and 1500 px, the gutter bars, the tabs, scrolling to a linked name, and the settings section are unseen.
- **Not done**: the "Waiting for approval" box of the plan page (`WaitGo.tsx`) and `checkFound.ts` in the plan page's folder, which other branches own; the Map's two seconds of "Drawing the map…" on first open; a failure line that says what to do next (the page's `Failure` joins the line with the server's message, so a next step cannot end it); a check that compares built code with the signatures; `written` is not checked against the neutral signature; a class is projected only as a constructor; a type of another plan's shape links nowhere (it says which shape it is from); the kinds of a name (function, class, table) are no longer drawn as icons.

## Instruction texts judged against rules: what is there

Every text a model reads as instructions in the prototype is judged against devflow's `agent-text.md`, by a judge that reads devflow's `agent-text-judge.md`; `AGENT-TEXT.md` names the texts and this project's own words.

### What is built

- **The rules**: 19 rules for instruction files, agent definitions, briefs, prompts, notes, tool and parameter descriptions, and tool answers, drawn from Anthropic's, OpenAI's, Google's, and Meta's published guidance and the author's standing rules, so they hold for other providers' models too (devflow `agent-text-sources.md`).
- **The instruction files**: the project's chat now holds the contract section and the calls it is told to use, since it reads only `SESSION-CHAT.md`; the plan-only calls sit in `SESSION-PLAN.md`; "approve" and "step" throughout; reasons and actions for each rule; long sentences as lists.
- **The texts in code**: tool and parameter descriptions say what a tool returns and when to use it; the coordinator's refusals say what it can do (`server/builds/refusals.ts`); the asked model knows it has no tools (`asking.ts`); a cut report in a builder's brief is marked (`server/builds/cut.ts`); notes call the author "the author".

### What was checked

- The rules were judged against themselves twice and revised; six judges then read every instruction text (about 240 findings); two builders fixed them; each half was rechecked (0 Blocking, 0 Important after its last round); the gate holds 494 tests.

### Not built, and open

- The agent definitions in `.claude/agents/` have findings ("her rulings" with no name, the same block in five files, no fallback without a report path); they belong on `main`, not this branch.
- `server/chats/checkers.ts`, `server/sessionTexts.ts`, and the type lists of the `shape` tool were not judged.
- No limit in the instructions (two to four ways, 100 and 250 words, up to four matters, two to four points, three to seven parts or steps) has been measured; each says so in its text, and real talks are to show which is too tight or too loose (d-k30eaj).

## A plan's chat in full, the step map top to bottom, the check grouped, and the shape as documentation: what is there

Built from her reactions of 2026-12-05 17:38 to 17:44 (CHAT-1, MAP-1, SIG-1, and the shape's comments), by three builders, two reviews each (one Claude, one Codex), a fix round on a second machine, and two rechecks.

- **A plan's talk in the chat** (`web/screens/chat/TalkTurn.tsx`, `TalkLine.tsx`, `talkLines.ts`, `ExchangeHeading.tsx`, `exchangeAbout.ts`, `web/styles/talk.css`): every message in full, none indented, each with its speaker's name and a colour mark; a check line opens to every finding; each exchange has a heading "Exchange 3 · Registry".
  The heading takes the `about` a framing session gives with `talk-say` (new; `TALK-RULES.md` says to give it), then the area of an ask or settle, then the first sentence as plain text.
- **The step map** (`web/screens/planpage/StepLanes.tsx`, `useLaneLayout.ts`, `lanes.ts`, `alignRows.ts`): top to bottom, one row per depth in step number order, cards at full size with one top edge per row; zoom shows only where the drawing is wider than the room.
- **The plan check** (`shared/shapeShared.ts`, `web/screens/planpage/CheckBox.tsx`, `groupFound.ts`, `signatureLine.ts`): a thing in a data file (`.json`, `.yaml`, and the like) needs no signature; findings group by kind ("13 functions used by another step or plan have no signature. Add their parameters, result, and failures."), names one per line; the head counts findings; "Plain check" is gone.
- **The shape of the code** (`web/screens/shape/code/`, `shared/shapeDoc.ts`, `web/styles/shapedocs.css`): each name has a bold heading, its description as prose, tags "Step 1" and "Contract lines 7, 8", fields as rows with their descriptions beside them, "Not yet a type" for a type written in words, a dashed mark and a legend for a type that names nothing, and "No fields written yet".
- **Checked**: on a scratch copy of her sudoku-lab chat at 1500 px before the fix round (map 918 px tall for 9 steps, the chat's headings, the grouped check, the shape's prose); 557 tests.
- **Not checked**: the page after the fix round, and a real session giving `about`, which needs a restart of 4600.

## A mock stage between the contract and the plan: proposed, not built

The author, 2026-12-10: "I guess what lodge currently lacks is mocking..", and on writing it up as a part of the roadmap: "yes".
Today a part goes from its contract to its plan, and nothing in the loop draws a look for her to react to; the looks of this prototype were each settled outside lodge, in the chat (the table above: "awaiting the author's look").

What the stage would hold, from the mock rounds of another project of hers, where she ruled each point:

- **It applies to a part that changes what a person sees**, and is skipped for one that does not; the part's contract says which.
- **A mock is drawn on the real screens**: the running app with the change put into its page, never a picture drawn apart from it, so she judges it where it will live.
- **Rounds**: a session shows the shots, light and dark, takes her reaction, and revises until she is happy; each round is committed and pushed as it goes, so no round is lost.
- **A question with options comes only once the look is settled**; before that the rounds are talk, not a form.
- **Her "looks good" settles the look**: the shots and her reactions are kept with the part, the plan waits for it, and later work stays inside the settled look.
- **A self review before she sees a round**: the session looks at its own shots against the part's contract and her last reactions, and fixes what it finds first.

Open: where the stage stands on the roadmap and in Waiting, how a session puts a change into a running page for a project lodge does not know, and whether a part can be planned while its look is still in rounds.

## Not there yet

Live updates by server-sent events (s-w46592), reading an artefact's older versions, assigning a task, marking it done or reopening it, closing a thread, raising a doubt or a concern from the page, attachments, the timeline beyond 100 records, passkeys, tokens, and machines under Settings, and installing as an app (s-wrksm5).

## The author's reactions

- 2026-12-05 17:47 to 18:08, on where agents run and which: "run the agents on [the second machine]", "and consider using codex too for what it's worth", and "I still don't see why we don't also try out codex builders". Reviews, fixes, rechecks, and trials now run on the second machine from a scratch clone, with Codex as one review angle and, in the trial, as a builder.
- 2026-12-05 17:51 to 18:03, on what a build step looks like: "Can we think about what a build step would look like in lodge? Since other steps are also talk/chat hybrids and have explicit check steps here and there which is different to the build/review loop?", then "The planning is already quite tight knit in places. So in places where it isn't or specifics, like \"text\" (documentation, outward facing strings, etc.) which as we know benefits from rule judging it might make most sense to have a checker/judge in the loop? But not with the dev session waiting for it but them working in parallel.", and "A: acceptance waits" (BUILDJUDGE-1); recorded as d-a09yz7.
  Asked whether to try it first: "would it make sense to run trials for this?", "A - first self review on the trial design", "and I'd be interested in maybe also trying different models/providers/efforts? what do you think?", "why only the judges?", "would it make more sense to do this with the plan currently on sudoku lab? because that's the shape that the builders also would have to work with?", "A" (TRIAL-3: the text-judge trial on the prototype's own UI tasks, a builder trial on sudoku-lab), and "and sudoku lab would get a text judge for documentation as well as rules judges for the code".
  Running: the text-judge trial (8 runs with Claude builders, 6 with Codex builders), and rulebooks for documentation and code being written for devflow.
  Waits for her: the 13 signatures and her approval of the sudoku-lab shape, before the builder trial.
- 2026-12-05 17:44 to 17:46, "should each planning step get a fresh chat?", then "B: own chat per step" (FRESH-1); recorded as d-k8send; being built.
- 2026-12-05 17:38 to 17:44, on the plan chat and page: "Hiding most of the messages length in the plan chat does not really help with understanding what's happening. Also check the current plan page and tell me what you find.", "and for the map I'm wondering if the layouting can be improved?", "also the indented layouting does not really work for me (in the chat)", "A" (CHAT-1 and MAP-1), and on the check's 16 findings "what about this?" and "A" (SIG-1); on the shape's code view: "this is what I requested, but I think it could be displayed nicer with nice rendering of the comments for example." Built; see "A plan's chat in full, the step map top to bottom, the check grouped, and the shape as documentation: what is there".
  Found on the page and not changed yet: the session in her seat argued twice against the four rules she chose to ship, since it got her answers only in its first message (`server/talk/seat.ts`, taken up by FRESH-1); the approval's reason ("the check found something the session did not fix") does not match the text under it; bare IDs and "row" in the sessions' texts; "Way not taken" twice on a settled card.
- 2026-12-05 17:37, "Restart now": 4600 restarted on f5ff091e with the limits marked as starting values.
- 2026-12-05 17:26 and 17:34, on the limits in the instructions: "I think some of those were based on some experiments/measurements. Check for that." The sessions that wrote them show none measured; the talk's trials of 2026-12-04 measured grouping matters a turn against one matter a turn, never a limit's value, and two to four ways likely follows the question tool's own limit. Then "A: starting values" (NUMBERS-1): each limit stays and says in its text that it is a starting value, not yet measured; recorded as d-k30eaj.
- 2026-12-05 17:20, "A: decides, flags two" (SEAT-1): the session in the author's seat decides a talk's matters and names as the author's what a user would notice and what another part relies on, as its instructions already say; recorded as d-65rqr7.
- 2026-12-05 16:29 to 16:41, on instruction texts: "Can you also run a text judge over all text that is used as instructions to a subagent. First write a set of rules for such text. Then run them on itself and then on the texts.", "after judging the rules against themselves revise them based on that.", "don't only take anthropics guidance into account, as lodge may also run other providers models", and "can you put that into dev tools? the text for agent rules and judge? I imagine that being useful elsewhere too." The rules and the judge went to devflow.
- 2026-12-05 15:01, "is visual mocking already implemented in any way? How is that integrated into planning?" Only as a mark on a part and a first step of its plan that a builder writes as files; the page does not show a mock, and since building is apart from planning, that step now sits in the build, while lodge's default workflow puts the mock before the plan (s-0tn1e8).
- 2026-12-05 14:56 to 14:59, on the shape of the code: "could it make sense to display this in a more code like manner? with \"files\" in tabs and functions and datastructures as stubs with comments on them as \"documentation\"?", then "A" for signatures only for names another step or part uses (SHAPECODE-2), "Maybe this should be saved in a \"neutral\" description that can simply be projected in whatever form is wanted?", and "A" for a neutral core with per-project projection rules and a written signature where it falls short (SHAPECODE-3). Recorded as d-sbner1 (entry s-5g5ak3); not built yet.
- 2026-12-05 14:20 and 14:52, asking for a review of the plan page and of the shape of the code page "for usability and how well everything can be read". Found, among others: the approval about 2,600 px down the plan page, the step map running off its right edge, no approval on the shape page, and the same structures shown twice there. At 14:35, on when to fix them (PLANUX-1): "A: after the merge". Not fixed yet.
- 2026-12-05 14:05 to 14:10, on building and planning: "It makes no sense to me that building is part of planning. Planning is.. well planning and ends with a finished plan. Which is then built." (d-7cpxa4), then, asked whether a build gets a chat of its own (BUILDSEP-1): "B, as it was before there would be a coordinator session for the plan implementation which dispatches task build sessions. The coordinator can also answer questions. Although this does not have to be this way necessarily, but this is what worked on the past." (d-dcvcsf), and "This is important to have dev work be able to work independently without me if I want that." (d-6beqnh). Built as the build chat with a coordinator; see "Building in a chat of its own, with a coordinator: what is there".
- 2026-12-05 13:57: "Can you serve this over the tailnet?" The prototype takes its page and requests from the addresses listed in a file outside the repository (see "Try it"), and the tailnet forwards one of its addresses to port 4600.
- 2026-12-05 13:17, on terms: "I would rather for lodge have this too without having to confirm everything before it can be used." Recorded as d-apew76, which adds to s-yvp3pf that a term is in use as soon as a session records it, for her to confirm. And: "and terms would probably be recorded inline in-turn just like points and decisions?" They are: a session records a term with `term` during its turn, and the chat shows it as a line.
- 2026-12-05 12:46 and 12:48, on terms: "in gloss there is a knowledge kind for \"terms\" so words that mean something in the context of the project and what it means. Would that make sense here too?", and then "context around the term would make sense to record, as you suggested". Recorded as d-1rg1sw (entry s-yvp3pf), for her to confirm; see "Terms: what is there".
- 2026-12-05 12:43 and 12:44, on the words of the page: "\"Give the go\" does not read well". The page says "Approve" and "approval" where it said "the go", and the sessions are told to say so too. And: "can the strings describing what was done also be more specific, like when a part is read it could say \"reading part ...\" and when its done \"read part ...\"". Each line of a running turn names what its calls were about, a part by its name and a record by its title (`shared/stepAbout.ts`, `web/screens/chat/turnWords.ts`). Not seen with a real turn yet.
- 2026-12-05 12:39, on a running turn's list: "What does \"took a step\" mean?" It was the words for every call that had none of its own; each call of a session has its own now, and a test fails where one has none.
- 2026-12-05 11:44, on a planning session asked to go through her open questions with her: "asking the planning chat to go through the open questions together with me did not work very well..", and at 11:46 "A and revert the project to before this". The session had settled three of her questions itself, quoting a message of hers that did not answer them. Her questions in a talk are now cards, one at a time with "1 of 3", each possible answer a button with what it means and the assumed one marked, and a field for an answer in her own words; the server takes a session's settle of her question only with the ID of an answer of hers to it and a quote of at least 12 characters from that entry (`shared/askedBook.ts`, `server/talk/answers.ts`, `web/screens/talk/AnswerCards.tsx`). Checked: on a copy of her project's chat at 1500 px, a re-asked question with three answers showed as a card, and choosing one sent it and started a turn. Not checked: a real session settling after her answer. Left from the review: two answers sent at the same moment can both be taken, and an answer while the planning is paused is not checked against it.
- 2026-12-05 12:24, on a session that wrote it could not list the roadmap's parts: "that should be possible". The sessions have a tool for it now (`chat-parts`, `server/chats/partsRead.ts`). And: "why is the \"ran with <model>, <effort>\" still everywhere in the chat?" It was taken out of the planning chats only; a chat now says it once, and again where it changes (`web/screens/chat/ranLines.ts`). Not seen on a page with real turns yet.
- 2026-12-05 11:56, on builds that ask before they run a command: "B, but there should always be options to (from the ui) easily set it such that everything can run without having to wait for me." Asking and the sandbox are settings with a switch for all projects and one per project, and each request offers "Run every command in this project without asking" (see "A review of the code, its tests, and how builds run commands: what is there").
- 2026-12-05 11:29, on the review's findings: "And do all (A)", and a minute before: "can you also have agents work on writing tests for this? possibly through going through the code in areas where things are already settled, reviewing it and adding tests? would that make sense?", later "the agents should make sure that tests can still always run fast". All 38 high findings went through two fix rounds with a recheck each; the second recheck still found new problems in builds and take-back, and she chose to merge after a finishing pass, with what is left written down as open.
- 2026-12-05 10:18, on what a roadmap is over time: "I've been wondering if 1) a roadmap can be changed/revised later and 2) a project may have multiple roadmaps I think. For example maybe at some point something like a bigger refactoring or cleanup of a projects codebase might come along and that would be its own roadmap then, living beside the original one. Also, maybe when something is built and I realise I want new features I'm wondering where those could live well."
  On a refactoring: "a refactoring for example takes the codebase as it is right now and reworks it. So it touches everything. It should not change what exists as features and while that goes on probably no other features are implemented."
  On new features: "I guess new features could become a part of the roadmap? Either changing or adding to existing points or adding wholly new ones."
  She asked "Is \"a new round\" a wholly new one or one building on what's there?" and took the one that builds on what is there ("then A"), and for a refactoring a second roadmap of its own kind beside the first ("A").
  Both are built (see "Rounds of a part, and a rework beside the features: what is there"): a built part is taken up again as a round on the same part, with its lines marked against what is built, and a rework is a second roadmap whose stages keep every contract of the features true and which holds the building of features while it is in progress.
  Built by a subagent on her word ("delegate this too"), reviewed by a second one: 10 findings, 9 fixed, 1 in part (the parts of a roadmap are still derived in four places).
  Seen on a made-up project on a scratch copy at 1500 px: the switch between the roadmaps, the rework's head, the hold's reason, "Round 2" with its lines marked unchanged, changed, and new, and the earlier round folded on the plan's page.
  Not checked: a real session making the calls, which needs the prototype restarted, and the page after the fix round.

- 2026-12-05 10:33, on the questions for her in the planning chat: "it would be good to be able to fully see questions for me (so fold them out like the points on the right) and maybe reference it directly." A question at the left of the chat opens in place to what holds until she answers, and "Answer in the chat" starts her message with the question's words (`web/screens/chat/AnswerButton.tsx`); the same button stands under a question in the chat.
  On the session's reply "Your go on the contract is the next step." while four questions waited: "the chat should not say that the next step is me confirming the contract if there are questions left for me. It would make more sense if it went through those with me." The planning instructions now say so (`SESSION-PLAN.md`); no session has run on them yet.
  On the lines of a matter passed between the chats: "the messaging seems to work nice now, but it takes a lot of space, how else could that be done?" Each is one line that opens (`web/screens/chat/PassedLine.tsx`), 24 px where a paragraph stood.
- 2026-12-05 10:12, on the planning chat: "I do like how the roadmap chat displays points inline and on the side, that's quite nice to look at and compact. Check the planning chat visually to see that that also is nice to look at and compact." It was not: a settled thing took three lines where the roadmap chat's record takes one, and the contract stood in the chat in full.
  A settled, set-aside, or taken-back thing is now one line in the look of "Recorded" and opens to its text (`web/screens/chat/TalkGroup.tsx`), the questions have the roadmap chat's question look (`TalkAsked.tsx`), a long text opens from its label row (`TalkTurn.tsx`), a waiting contract is one card that opens (`web/screens/run/GateLine.tsx`), and both sides show short rows with icons (`web/screens/planpage/PlanChatSides.tsx`).
  Measured at 1500 px on one plan's chat: 6,606 px before and 2,856 px after beside the page, 4,937 px before and 1,967 px after in the middle, where neither side scrolls any more.
  Built by a subagent on her word ("give all to an opus subagent"), which also had its strings judged: 12 strings, 4 findings, 4 changed.
- 2026-12-05 10:03, on a planning session that wrote "Both are changes for the project's chat" and left it there: "There should be some interaction available to handle things like this. It can always happen that in a "sub"chat some point comes up that needs to be escalated and that should not have to happen by hand." A plan's session now passes such a matter on with a call (`pass-on`), which stands in the plan's chat and arrives in the project's chat, where it starts a turn of the project's session; that session changes the roadmap or asks her as it would for a gap of its own, and passes back what became of it (`pass-back`), which arrives in the plan's chat and starts a turn there (`shared/passCalls.ts`, `shared/passedOn.ts`, `server/chats/passing.ts`, `web/screens/chat/PassedLine.tsx`; the sessions' instructions in `SESSION-PLAN.md` and `SESSION-CHAT.md`). The planning goes on meanwhile. Checked: the calls and what each chat's list holds after them, in a script; the page and the server pass the gate. Not checked: a real session making the calls, which needs the prototype restarted. Not built: a button for her to pass on what a session only said in its reply, and the same way between a subpart's chat and the chat of the plan above it.
- 2026-12-05 10:03, on the chat in the middle: "the chat does not seem to have margins as I asked for (there should be information in the chat that would make sense to put there?)" The margins she meant are the two sides of the project's chat, and the first build only centred the column. The planning chat in the middle now has both: at the left an outline (its talks, proposals, and what it passed on, each a jump into the chat), the questions for her with what the sessions do until she answers, and what was set aside; at the right what the talks settled, by area, each opening to its text and what it rests on, and what was passed on to the project's chat (`web/screens/planpage/PlanChatSides.tsx`, `web/parts/PageWithChat.tsx`). Seen on her plan's page at 1500 px. The labels of both went through the text judge: 29 strings, 9 findings, 8 changed; "Waits for an answer" stays, since "Waiting for your answer" is about her and this is not.
- 2026-12-05 09:49, on the contract on a plan's page: "And overview the contract visually, it looks very.. bland?" It was ten grey lines in dashed boxes of one weight, with a sentence above on who wrote which. It now has its numbers above the lines (lines, from her records, written by the session, new since the roadmap, covered by other parts), an edge on each line in the colour of its source, a tag on a line the session wrote, and what other parts cover as cards under the part's name (`web/screens/planpage/ContractSection.tsx`). Seen on her plan's page at 1400 px. The labels of this and of the chat in the middle went through the text judge: 9 strings, 2 findings, 1 changed (each number says what it counts); "the planning session" stays, as on the plan's page. Not built: lines grouped by what they are about, since a line names no area.
- 2026-12-05 09:49, on the plan's page: "it might be nice to have a view where the chat is the central piece. with margins as in the roadmap chat or appropriate here." A button in the head of a page's chat puts the chat in the middle, as wide as a chat of its own, with the page folded to a strip at the left; the same button or the strip brings the page back (`web/parts/PageWithChat.tsx`). Seen on her plan's page: both ways.
- 2026-12-05 09:48, on what stayed as before in a talk's lines: "Fix the point under \"still as before\"". A part's ID reads as its name, a record's or a task's as a link under its title, and a key in a check's finding as the thing it names (`web/parts/Refs.tsx`); the model a turn of the planning session ran with stands in that turn's label, in place of a line of its own. Seen on her plan's chat: no ID left in the talk's lines.
- 2026-12-04 23:07, on the lines of a talk in the plan's chat: "could the chat infos be formatted better? and is everything that should be shown there shown, and well?" Not everything was: what the talk settled, set aside, and took back had no line at all, a check showed only its number of findings, and every line was one grey sentence that began alike. Each is now a labelled line with its content (see "In the plan's chat" under "A talk before each task"). Seen on her plan's chat: 17 lines for its talk, and a turn opened and closed.
- 2026-12-04 23:00, on the plan's page while its talk ran: "the page was just saying \"not finished and no session is working on it\" which was false", and "I don't see anything about what the chat is actually doing." No turn runs while the session in her seat answers, so the plan's chat read as idle; it now reads as working, with "The session in your seat is answering" and the time (`server/talk/desk.ts`, `server/chats/desk.ts`). The chat's lines for a talk now carry what was said: the start of what the session laid out and of the seat's answer, each question for her in full, and the map's number of areas (`web/screens/chat/notices.ts`). Seen on her plan's chat after its talk: the lines. Seen on a copy with a real session: the status changing between the two, never idle, through three exchanges.
- 2026-12-04 22:59: "why does \"plan this part\" still navigate to the project chat?" It was left from before a plan had a page of its own. The button now leads to the plan's page (`web/screens/roadmap/Roadmap.tsx`). Not tried with a click, since the click starts a session on her plan.
- 2026-12-04 22:47, on the part whose planning was taken back: "clicking \"plan this part\" now does.. nothing?" The server still counted the plan that was taken back and refused, and the refusal showed far from the button. The roadmap, the open points, the question list, and the talks now read a chat without what was taken back (`server/chats/roadmap.ts`, `server/chats/points.ts`, `shared/questions.ts`, `shared/talk.ts`), and a part planned again starts a chat of its own. Tried on a copy: the plan starts and its talk before the contract runs. Not changed: where the refusal shows.
- 2026-12-04 22:42, after taking back the planning of a part: "taking a whole plan back dropped all rows, not just what was added through planning." The taking back had also hidden the contract lines written on the roadmap before the part was planned. It now takes only the contract written in the plan's own chat (`server/takeback/things.ts`). Seen after a restart: the part is "Not planned" again and shows its two lines from the roadmap.
- 2026-12-04 18:51 to 22:11, on the section "Questions and decisions" of a plan's page: "a bit overwhelming and I'm not sure if those are points that should be talked through/corrected in some cases? Review this as it is right now, let's talk this through."
  On what comes first: "Areas first", and "not everything can be known to be asked at first, because some things only become clear when thinking about other things".
  On the two kinds of areas: "for the 'automatic' areas there exists a draft-review loop (or should exist), but the other areas I think should rather be talked through, maybe? Similarly to how the first roadmap chat works, I like how that is designed."
  On speed and the end: "It's fine if it gets slower for more thorough work.", "the roadmap planning also stops without any rounds or anything, that's just when the agent has no more open points left.", and "It's fine any ways but if it can be faster that's preferred".
  On watching: "for the real thing it would be nice to be able to watch that live then.", "with the option to steer".
  On areas: "It might make sense to define what an area is not through questions but through what belongs to it?", "so propose the areas and what belongs to each".
  On what the sessions may read: "so web access, file access to the project as well as access to the information recorded".
  On the two sessions: "not 'proposer' and 'reviewer' but a chat which frames things for me and I answer them step by step, that's not a review process, that's collaborative.", "it's an agent filling in my seat.", and "and I could always pick to do this interactively myself".
  On turns: "Could it make sense to group some things per turn?"
  On the first full test: "Is it now doing too much for this part of the planning?", then "Check this against the whole planning processed as set right now", and to when the talk runs: "Per task".
  On talking afterwards: "After each of these steps, can I also talk with the chat that was used to get there to settle things I would like to talk about when reading these?"
  On the shape talk: "could some of that run in parallel?", "Is the run length here appropriate?", "Because at this point there is already so much fixed that this is more straight forward, but a review is beneficial still?", and "could a mixed model work here, which works as a talk but in bigger chunks and partly parallelised?"
  To the comparison of the four ways: "Build it".
  What was built is under "A talk before each task".
- 2026-12-04 16:38 to 16:44, on how the contract is displayed: "mock it", "mock it here in the chat first", "show it in the context it would be shown in", "self review", "redo it", and to the second mock "Build it". On a plan's page the section that waits for her stands first under the head and holds her go under what she gives it for (`web/screens/planpage/PlanSection.tsx`, which now only marks the section), so the box at the top did not carry a proposal's go then; it does again since the plan page's fix (see "The plan page: reading it, and what waits"). A contract's lines are cards with their marks in every place (`web/screens/run/ContractLines.tsx`), dashed while the contract has no go, with the rows that work on a line wired to it on the plan's page, and the first three shown in a planned part's row on the roadmap. Seen on a copy of the data: the detail questions on top with the contract as a draft below, and the roadmap row. Not seen: a contract that waits for the go, since no project is in that state, and the wires with real rows, since no plan in the data has rows that name their lines; the wires were looked at with rows put into the page by hand.
- 2026-12-04 16:27 to 16:33, asked for more to improve on the roadmap ("Other things that could be improved on this?", "More?", "Also in the interaction"), then to fixing the fifteen points found: "All fifteen", and "don't only look at it flat but judge how the interactions with it work". A part's row now has its head in `web/screens/roadmap/PartHead.tsx` and its actions in `web/screens/roadmap/PartActs.tsx`: the whole head unfolds the row, an unplanned part has "Plan this part" where a planned one has "Open plan", the chip of a planned part is a link, a folded row says what the part is, dropping asks once more, the list has a line of counts above it, and the menu of a plan closes on Escape and on a press outside it. Tried with clicks on a copy of the data at 375, 744, and 1400 wide: unfolding, the menu, dropping and putting back, the chip's link and the way back. Not tried: dragging a row, and "Plan this part", which starts a session.
- 2026-12-04 16:24 to 16:25, on that link as first built: "that's there now but visually very non-obvious", and to fixing the five problems of a visual review, "Yes, fix them". "Open plan" is an outlined button at the right end of the row at every width, the row has one underlined link to the planning chat, and the part's own actions are smaller (`web/styles/roadmap.css`).
- 2026-12-04 16:18 to 16:21, on Overview: "There is no obvious way to get from the overview a specific plan page.", and on a plan's "Open the chat" leading to the project chat: "it does not in any way make sense why that goes to the project chat". The link now goes to the plan's planning chat (`web/screens/plan/PlanBoard.tsx`). Asked where the way to the plan page goes on a part's row (OPEN-1; A is a link "Open plan" in the row's head, shown without unfolding): "A" (`web/screens/roadmap/PartRow.tsx`). The cards of the view by attention still lead to the old task page.
- 2026-12-04 15:59 to 16:00, asked whether to look at why one small step drew seven findings of one check, and then whether to fix the three causes found: "Yes, look at it", "Yes, fix all three".
- 2026-12-04 11:10, on how a build page with many waiting findings is answered (MANY-1; A groups them by check, each group with one answer for all and a fold with the single findings): "A".
- 2026-12-03 23:38 to 23:55, after the run of one made-up project through the whole path: the findings were fixed at her word of 23:06, "fix any findings after that."
- 2026-12-03 23:06 to 23:09, on the same thing shown twice on a page:
  Asked whether one made-up project should go through the whole path next, or the repeats first: "repeats, then run it through and fix any findings after that."
  Asked which of the two places carries the buttons and fields (TWICE-1; A is the box at the top, with the other place showing the thing without controls and pointing to the box): "A".
  On saying "Written by the session" once above a contract's lines, and dropping the cost page's legend in favour of coloured "By kind" bars (SAME-1): "A: both".
- 2026-12-03 15:46 to 16:50, while the pieces were merged and looked at:
  After two scratch servers had each used up the machine's memory: "It now happened twice that ccd was closed because of memory limitations".
  Every scratch server runs under a memory cap since, and no tab stays open on one while its page's files are edited.
  On how the maps are laid out: "what layouting engine should be used for nice graphs?", then "Okay then make sure Elk is used".
  On the pages as first shown: "With what can I interact there?"
  On a seventh place "Runs" in the rail (RAIL-1): "as it's built Runs would be Cost, and if you say it fits into overview that's great".
  Cost is a view of Overview now.
  On the pages at her pane's width: "it looks like a lot of these pages have layouting problems?", and "also look for things that seem cluttered or hardly usable".
  A layout round followed: a drawing uses the room it has, its text is never drawn below about 12 px, and zoom controls show only where a drawing does not fit.
  On the same thing shown twice on a page, such as the builder's question in the box at the top and in the chat: "why the repeats?"
- 2026-12-03 15:19 to 15:30, while the pieces were being built:
  On pages and chats: "I did say I wanted to see chats for planning and building but I did not say that that's all I wanted to see. It might make more sense to have a dedicated page for a plan or build which has a chat in it but also other things around it."
  On a mock of a plan's page with the chat as a column at the right (PAGE-1 B): "I think I like the previous mock you had".
  On the map: "Is the \"shape of the code\" now always \"only\" a graph? Does that always make sense?", and "Does it also show data structures?"
  On a mock of data structures as cards of fields, asking for a self review: "I think the \"... returns one\" is not necessary".
  "Does a finished plan also then display this kind of information? Independently of whether I wanted to check them or not?"
  On a plan of subparts, which the agent had meant to show as its subparts' shapes folded together: "well, but a list of subparts might have other interesting properties that could be shown?", and "And yes, I want to have as many things visually laid out as possible."
  On a list of what else could be laid out across a project: "They all sound good".
- 2026-12-03 15:11 to 15:17, on a screenshot of the card that proposes the shape of the code: "this needs some nicer UI".
  After two sketches of a tidier list: "Are there other (possibly nicer) ways of showing these and maybe also how they should interact?"
  On a sketch of a map of files, names, and what uses what: "the map as drawn is a bit ugly, but that's a lot more interesting than just the text".
  Asked whether the shape gets a list, a list and a map, or also a path for each line of the contract (MAP-1): "C I think", and "think about other scenarios".
  On eighteen scenarios and which of them the first build covers (SCEN-1; B is all but the change against the accepted shape, the map as a build's progress, and planned against built): "eventually C but we can start with B".
- 2026-12-03 14:58 to 15:03, on sketches in the conversation of a plan's page, a build's page, and Settings, on a made-up project:
  She asked for a self review of the first two, then for a redraw with its changes, and of what the redraw left open: "and solve the \"still not solved\" items too".
  On Settings: "how much of the settings should (only) live in settings and how much can be overwritten per run? (I might have overlooked that in the sketch)".
  After a self review of the agent's answer, on the corrected cut (one chain from a row up to all projects for what says how a run is done, a rule for code holds for the project only, and every run keeps what it ran with): "I think so."
  The design that came of the talk and the sketches is under "The design from the talk of 2026-12-03".
- 2026-12-03 14:42 to 14:58, a design talk on her points and the agent's open ones, at her word: "let's go through all my earlier and your (earlier) points in order and talk about them until we converge on a design, then you build that."
  Nothing of it is built.
  - On what she sees of a plan, with a screenshot of a part on the roadmap that shows its rows by name only: "I mean, this is currently all I see".
    Asked where a plan is read (SEE-1), she took a page of its own for each plan.
  - On a planning session: "Can I see the planning session working and will it, as the roadmap planning at the start, have live recording of when it asks, records, etc. something?"
    It has, in its chat.
    Asked what it reports beside the plan (REPORT-1), she took what it read, and for each decision the ways it considered and dropped.
  - On her say in details (SAY-1): she took areas set to hers or the session's once for a project, a list of questions at the start of each plan sorted by that, and single questions movable.
  - On provider, model, and effort (SET-1): she took Settings, a project, and a single plan or step, and added: "A planner can also suggest a model and effort for a specific part."
  - On rules for code and their check: "there are two things here I think. One is that I currently don't at all even see the implement-review-fix loop in the tool at all. The other is that I'm wondering if more fine grained checking could make sense while the session is writing code, not after the fact. Effectively as an interaction between an implementer and a set of judges?"
    On judging each write: "Hm, does on each write make sense? Could we make the agent report \"checkpoints\" where specific things can be judged?"
    Then: "Lets think about what judges check and then from there think about the checkpoints and when/how much to check."
    On the list of seventeen things a judge could check: "We need to make sure that live judging does not become too expensive."
    Asked what a model judges while the builder works (LIVE-1): "I think some judging during the process might help. But that would have to be tried out. Could also just be a setting."
    The agent's fill-ins, which she let stand: checkpoints from the shape of the code with the builder's own added, a finding goes back once and the rest waits for her, and a record or an answer of hers wins over a rule for code.
  - On how a step's changes are kept (KEEP-1): "git but an agent or lodge merges".
  - On what becomes of a run she took back (BACK-1): "there should be an option whether it should be kept or discarded. And earlier kept ones should be able to be discarded later too".
  - On the agent's four open points (a step built against a stand-in, needs, planning chats, and two shapes that name one file), with what it would do: "Sounds good."
  - Then: "Should we sketch something first?"
- 2026-12-03 14:39, on a builder that reads and writes files and has no shell: "it's quite problematic that a builder has no shell or anything. Builders need to be able to run freely and execute code and tests, etc."
  Asked what the shell may reach (BOX-1), she asked "Why does it need to be confined?" and settled it herself: "A builder would run under the same auto permission rules I would run a builder under anyways, or this session runs under."
  Built so.
- 2026-12-03 14:37, after the planning chats were built, on what she wants to think about next; nothing of it is built or mocked:
  - On a plan: "I would like to think about what a plan actually has as data, and what I can see about that. What plan and build sessions report."
  - On her say in details: "Currently \"Only\" UI needs mocking, but maybe I want to talk through detail questions first and have an influence on that (as I do have opinions on things)."
    And: "it might make sense to at the beginning of planning figure out what kinds of areas/questions there are and on which I might want to have a say and which are fine to have the agent decide on wholly."
    And: "Maybe I want to have a say in how modular the software should be, how concerns are separated etc."
  - On sessions: "I also want to be able to control the provider, model and effort for sessions."
  - On rules for code: "just like there are writing rules there should be rules for code. From architectural rules and workflow rules (TTD for example) to how comments or functions should be written, etc. And these should be given to an implementer but that too should have some sort of checking built in just like in the initial planning and further planning and so on."
  - On a builder's report: "The result of an implementer right now is only a bunch of text, that needs improvement too."
  - On going back: "I need to be able to revert more things, like a dev step or a plan step. Anything really. This is especially important for testing currently as I will do something, then we improve the process and then I will do the process again."
- 2026-12-03 13:57, on where planning happens, once it was built: "Ah, planning then goes back to the normal chat, I would have expected a separate chat for it as I would expect different planning steps to also be able to happen simultaneously."
- 2026-12-03 14:01, on the same: "Aside from things happening in parallel it's also good (I think) to have a clean context and re-read from the project records fresh?", and "sometimes parts/subparts/whatever have to be planned consecutively, but not always. There should be some sort of dependency structure built in that makes explicit what can and can't be built before something else."
  Asked whether a dependency says what it needs of the other (DEPS-1), she took that it does: "Sometimes you need the specific implementation to build on, sometimes only the shape of what's to be done. That then means different things in practice (does building need to wait for example, or only planning, etc)."
  She saw a mock of the roadmap with needs and of one planning chat in the conversation, and said "Yes, build it".
  Built under "Planning chats and what a part needs"; she has not seen it built.
- 2026-12-03 13:00 to 13:24, on planning a part, before anything of it was built:
  - On levels: "We established earlier that plans can live at different levels. For bigger projects a plan for a part might split it into subparts first which get their own individual plans on the detail level. For smaller parts they can be planned for implementation directly."
    Asked how deep (LEVEL-1), she took any depth.
  - On what a plan is planned against: "when something is to be planned there should be some kind of contract written down what the part can do when it is planned. Otherwise what is it that is planned against?"
  - On when: "It feels like for roadmap parts the contract should be settled, at least roughly, during its \"planning\", so in the initial chat."
  - On her go: "I feel like I would confirm a roadmaps shape without having looked at each parts contract. I would do that in the next step then before or when starting a plan step."
    Asked whether the roadmap's proposal should show the contracts, she said "as now".
  - On the roadmap check reading contracts: "this increases what the roadmap check does and possibly exposes more questions that need to be answered before the roadmap can be written down. Which is fine, but it should not become too much I guess?"
  - On what she sees after "Plan this part": "depending on the level of the planning again different information shown could be interesting, even if planning is more autonomous.", and "for code I would find it interesting to talk about and see the rough shape of what would be built (e.g. what classes/modules/functions an so on) without the specific code."
  - On who decides: "sometimes I might want planning to happen completely autonomously with the agent settling decisions and sometimes I might want to have a closer look during the process. That should be adaptive. to what I want."
  - On the mock's words: "\"Stop after the current task\", right? Not the next stop. Generally the usage of \"stop\" in there feels weird."
    The places are where the session waits, her button pauses, and "stop" is kept for halting.
  Built under "Contracts, levels, and where the session waits"; she has not seen it built.
- 2026-12-03 12:14, on planning and building: "I think that part is currently quite.. poorly thought out in the UI at least and probably in a lot of interactions.", and "form some expectations on how all of that should work for different scenarios and play them through on scratch projects with a real (cheap) agent interacting with the page/server. Note down the problems you find and fix them to make a first draft of a better UI for all of this."
  A first draft of planning as steps the session works out in the chat, and of building by real builders, is under "Planning and building a part"; all of it is the agent's choice and waits for her.
- 2026-12-02 15:08, on trying the list's new field: "i'll test it myself"
- 2026-12-02 15:02, on the list after the first chat with the debug view: "given the thinking summaries and full debug log do you think the list we last implemented works out? Should there be instructions such that it grounds less?"
- 2026-12-02 15:00, on the steps of a running turn: "for one turn there were a lot of steps in it the list at the bottom grew a lot vertically, that needs some way of folding away what's happening."
- 2026-12-02, on thinking that only arrives as a summary: "Okay, then build it with that."
- 2026-12-02 14:23, on what a session does: "It would be interesting to have a sort of debug view where everything every agent is doing is shown in the chat in order to see what is working and what is not working."
- 2026-12-02 14:23, on the mock of the working row above the field: "I think the mock works."
- 2026-12-02 14:23, on the list of what is still to ask: "Could the list maybe be turned off in the settings with it being on for now?"
- 2026-12-02 14:13, on where the working row stands: "What the agent is doing should float at the bottom of the chat above the input and not have an outline."
- 2026-12-02 14:03, on building the list: "can you test that first before building it into lodge?"
- 2026-12-02 13:57, on whether a session notes every point it sees up front or only the group it asks now: "Only the current group"
- 2026-12-02 13:54, on how many open points the form shows at once: "I think it's less the amount and more the level and how much discussion each could bring? Some might make sense to group together, some might not."
- 2026-12-02 13:53, on the open points of a turn: "And they should be ordered and asked in a sensible and meaningful order"
- 2026-12-02 13:36, on where a new project's folder comes from, of lodge making one, her choosing one, or lodge making one that she can change: "C"
- 2026-12-02 13:35, on which projects have a folder: "Projects generally probably should have a folder they live in, I think? With ot without a repo."
- 2026-12-02 13:25, on what a chat session can reach, of web search alone, web search and the project's files, or nothing more: "B"
- 2026-12-02 13:19, asked what she wants a session to do with other tools: "What should sessions in this position be able to do?"
- 2026-12-02 12:18, on how much the turn indicator shows, after I had described gloss as a label and a clock only: "as in gloss", then, of the choice with the step list: "that would be C I think", "or close to it"
- 2026-12-02 12:16, on the session's tools: "and real tools means an mcp server right?"
- 2026-12-02 12:15: "And we should think about what other tools the session gets", "like web search or similar"
- 2026-12-02 12:14, on finding out why a stopped turn lost a record: "I don't think we have to look at that if it's trying to find out about problems the new tooling should fix anyways."
- 2026-12-02, on a turn that waited in a loop of shell commands: "Why was it even running any shell commands?"
- 2026-12-02, on a long turn: "look at gloss, that has a per turn indicator of what the agent is currently doing and how long the turn has been going for. With turns becoming longer that would be good to have."
- 2026-12-02 11:55, on "Answer after the session has finished.": "turn not session"
- 2026-12-02 11:52, on the icon for what a preference shaped: "this should be small and not clutter or get in the way"
- 2026-12-02 11:51, on showing that a preference applied: "I think what I would do is have some small icon or indicator at each item/message this applied to and interacting with that would open a menu that offers to show this information."
- 2026-12-02 11:42, on the list of settled points in the outline: "I guess so far I only saw the left list growing, but having open points and the outline listed there makes sense."
- 2026-12-02 09:44, on the rename proposal: "That I could not easily change the proposal to something of my own and that one that was refined stayed as a line in the chat."
  Asked where a suggested name should live (NAME-1), she took the field beside the chat.
- 2026-12-02 09:25, on who settles what (STYLE-1), where A was "the author decides what a user would notice, and the session decides the rest and shows it": "what would be best for good interaction? A does make sense I think. But it might also depend on the knowledge of the user and working style preferences in general."
  Built as the default; preferences that change it are not built.
- 2026-12-02 09:17, on the chat between guiding and asking: "As you say, it's a weird place in the middle and that's how it feels."
- 2026-12-03 11:55, on what the order of a roadmap's parts means: "although generally a roadmap might have multiple parts that have a specific order it is not strictly necessary or even wanted to fully build one part before another."
  Then: "In practice a roadmap part is, during planning, split into a set of subparts which then have a more complicated dependency graph between them and also to other subparts of other roadmap parts.", and "each roadmap part can be planned and built independently in some way in the order that is proposed. But in practice building might be out of order there anways in a way that respects the subpart dependencies once they exist."
  On my proposal she asked to "ground this on how existing projects (lodge/gloss/..?) are actually built"; in two projects built from plans, parts were split only at planning, tasks named tasks of other parts as what they wait for, building overlapped, and one requirement was often built by several parts.
  - The roadmap check reads the order as one in which the parts can be planned and built, each on its own in some form, and no longer asks whether a part needs what a later part builds (`server/chats/judge.ts`).
  - A record that two parts each build a portion of is shared, and is cut into entries only where it says two separate things; the check, the text of a proposal that comes back, and the session's instructions say so.
  - The check's question on size asks only whether a part holds unrelated things, since a large part is split when it is planned.
  - A finding whose part the check names by its name instead of its number is kept; before, it was dropped without a word.
  - Tried on the ten check prompts of a real chat that had found something, reworded: the seven findings on order are gone, the three on a record of two parts now ask for sharing, and two made-up cases (a record in the wrong part, a part of two unrelated things) are still found. Not tried in a real turn.
- 2026-12-03 11:45, on a finding that the check of the roadmap leaves on a part of the proposal: "same for check findings on the roadmap?", and then "it should either ask me or fix it itself. if it can't find a good solution it may ask me about it or ask further questions to settle it."
  - A part of the waiting roadmap proposal that carries a finding waits like a record does: until the roadmap is proposed again without the finding, or an open point carries the part's ID in `about` (`server/chats/heldParts.ts`).
  - The reply is sent back once more in a turn while such a part waits and no point asks her about it, and each turn's input ends with these parts.
  - `chat-checks` lists them as `waitingParts`.
  - Tried on a scratch server with a copy of a chat; not tried in a real turn.
- 2026-12-03 11:17, on a record that a check left unconfirmed: "when a check finds something on a point and leaves it unvonfirmed why is it just unconfirmed and not asked again in the chat to confirm it?"
  Then, on how: "Could the tool basically \"prompt\" the chat to handle this?", "could the tool provide ids for things such that the session does not have to report it?", and "the session should be able to query everything, every information, every id, every finding and check result if it needs that."
  - The server keeps which records wait after a check and works out itself when one no longer does: it was replaced, she confirmed it, or an open point carries its ID in `about` (`server/chats/held.ts`).
  - Each turn's input ends with the records that wait, each with its ID, its finding, and whether a point asks her about it yet.
  - A reply is sent back once more in a turn while a record waits and no point asks her about it (`server/chats/calls.ts`).
  - The session reads every check of the chat with `chat-checks`: the checks kept in the chat with their IDs, those of the running turn, and the records that wait.
  - Tried on a scratch server with a stand-in check, and the wording of the sent-back reply once on a made-up case with a model; not tried in a real turn.
  - Not built: the page says nothing new at a point that is about a record.
- 2026-12-03 11:10, on my offer to warn in the page when a chat on file and the chat on the server differ, after a morning's chat was lost at a restart because no chat had been written since the evening before: "shouldn't it just save if they differ?"
  The chat is saved after every change instead of after a pause, and a failed write is shown in the chat's page.
  The earlier server had stopped writing after a reload of changed server code: on 2026-12-03 a reload at 11:11 failed, the server went on with its old code, and no chat was written after it.
  The server with a real session (`proto:session`) therefore runs without `--hot`, and takes changed server code at a restart.
- 2026-12-03 10:54, on a long answer to an open point that scrolled in one line: "when writing a long answer to a question I would like to be able to see the whole written answer (wrapped) and not scrolled."
  The field wraps and grows with what is written; Enter still sends the answers, and Shift with Enter starts a new line.
- 2026-12-03 10:45, on a record held although she had said what it says: "could it be that the checker does not get previous context? Because I did say some of these things in a message before."
  It did not: the check read only the part of her words the session named as the record's source, 52 characters of a message of 557.
  The check of a record in her words now reads everything she wrote in the chat, her messages and her answers, with that part marked.
  Asked whether it should get everything or a tool to read more (10:48), the agent's answer: everything she wrote in the chat, since her longest chat holds about 1,200 characters of her own and "said nowhere" cannot be judged from a search, and a search only for what lies outside the chat; her answer: "Yes".
  The check is also given up to six decisions she made in the project before, found by lodge's search for the record's title and text and filtered to her; the search runs before the check, so the check stays one call without tools.
  Tried on made-up records, and the search on the imported project; not in a real chat.
- 2026-12-03 10:37, on the Specification tab at the imported project's size: "specs with many entries still are mostly then just a list of entries with little structure there. Could that be improved somehow?"
  The entries carry no structure to show: in the largest area 47 of 53 stand at the top level, and "rests on" is all there is.
  Asked where the structure should come from (SECT-1), after a mock of sections inside an area against more areas: "A, sections".
  - **An area with more than twelve entries offers "Propose sections".** A model sorts the entries into three to eight named sections; the proposal shows on the page as it would read, with "Accept sections", "Change sections", and "Discard proposal".
  - **The page then reads by section**: the sections as a row of contents at the top, and a heading over each section's entries. An entry that rests on another stays with it, and an entry written later stands under "Not in a section" until it is given one.
  - **Changing** renames a section and moves an entry to another; a section left empty is dropped.
  - Sections only order the page, and no record changes. The server has no sections on an area, so the prototype's server keeps them, in its cache folder.
  - Not there: adding a section by hand, reordering sections, a proposal that comes by itself when an area grows, and sections when the page is grouped by part.
- 2026-12-03 10:13, on Records > Decisions: "It makes sense to me to have something to view decisions, but currently it reads like a log and is not very informative."
  At 10:17: "Before you mock both, review the general records page with specs and decisions and consider if this shape makes sense in total.", and at 10:20: "I think when reconsidering this whole design we should also look at a project with more entries. Like the imported lodge project."
  On the imported project (348 decisions) grouping by who decided alone gave one page of 274, and grouping by area alone one page of 248, so the list is mixed; mocked in the conversation, her answer: "Yes, build it".
  - **Decisions has the shape of Specification**: a list of groups at the left, the open group's decisions together at the right with their statements, and a decision unfolds in place as an entry does.
  - **The groups**: "Waiting for you", "Yours", then under "About the product" the agents' decisions by the area whose entries they made or changed ("No entry" last), then under "About the build" the agents' decisions by the task or plan they were made in ("No task" last), then "No longer in effect".
    A decision that changed entries of two areas stands under both.
  - **A decision's row** says how far it stands ("Yours", "Confirmed by you", "Not confirmed", or what it waits for), who decided it, "Rewritten once" where it replaced an earlier one, how many entries it changed, and its age; opened, it names those entries first.
  - **A confirmation is not a row.** The decision it confirms says "Confirmed by you"; a link to the confirmation still opens it on a page of its own.
  - **Each tab reopens what was last open under it**, and the tab follows what is open ("it might make sense to link an open spec to the spec list and vice versa"), so a link from an entry to a decision shows the Decisions list, and switching back shows the entry again.
  - The server has no read that gives a decision's entries and task for a whole project, so the prototype's server loads the project's records itself for this list.
  - Not there: the earlier versions of a rewritten decision are not folded under it, the question a decision answered is only beside the chat, her own decisions do not name the entries agents wrote from them, and in a project made in a chat "Yours" is empty because her answers are recorded as the session's decisions that she confirmed.
- 2026-12-02 18:48, on the records page: "would it make more sense to just list the areas and have a page for each area that shows the entries there together? Because at least as it currently is each entry is very small and they make sense together".
  Asked what an entry on that page opens into (AREA-1), with both ways mocked, she took "A, in place".
- 2026-12-02 18:42, asked how a record with a clean check should stand (CONF-1): "I do want to be able to confirm things just through answering questions. But the confirmed record should not overstate that and importantly not put provenance to me when the words did not come from me."
- 2026-12-02 18:36: "check what gets recorded as "in my words" and "written by agent", currently almost every recorded piece of text is written by the agent, and it does not read that way on the records."
  Asked how such a record is named (WORDS-1), she took "From your answer", with what was asked and how she answered in the opened record.
- 2026-12-02 18:33, on the list beside the chat: "it does not always make sense which entry opens when I open a specific one, like the three under "ways into the tool" right now.", and at 18:35, on the record that then opened under the row: "But why does the entry "comand line tool" have "cli" "mcp" and "web view" under it. I would not expect that to be that way."
- 2026-12-02 18:25, on the roadmap's parts in the chat (ROADIN-1), after a mock of three ways: "A", one line, with the go and the changes on the card only.
- 2026-12-02 18:19: "revert was not able to take back a plan", and at 18:21: "I reverted the chat to the first message to try out the changes.. but the first plan that was started (and was stuck, but that's for later) was not reverted as well"
  A rewind put the project's tasks back and left the session that was started on one; it now drops the sessions on tasks the project no longer has.
  Not tried in a real run, and why the plan was stuck is open.
- 2026-12-02, after the Records screen: "Can we do something against too many short entries? Or should we, even?"
  Asked whether to build a check for entries that cannot stand alone and a merge across decisions (18:14): "build both".
- 2026-12-02 18:00, on her chat's entries, after the agent named three problems (entries too small to stand alone, one thing spread over decisions in the order of asking, gaps that vanish as "follows"): "A" to cutting only where pieces go to different parts or change independently, "And yes, all three problems you mention".
- 2026-12-02 18:01: "The records should be easy to follow and informative enough on their own. Too small entries don't make sense and the over view should give them some structure of their own to understand."
- 2026-12-02 17:30, after that: "Should record be more data-structure like?"
  Asked whether she meant one decision that creates several entries, with parts holding entries: "Yes that's what I meant".
  On what a part lists (ENTRY-1) she took the entry, and added that the decision's title as a topic "is still better for that case if it comes up later"; on when a decision gets several entries (ENTRY-2) she took things that stand side by side.
  Before the build: "self review on the ideas before building", which made a part hold entries always, named the entries in the chat line, and sent every entry's text through the check.
- 2026-12-02 17:27, on a part whose line explained what a record under it also said, with a check's finding beneath: "hm, does this even make sense?", and then "splitting and sharing still make sense, but the fault introduced here is also something that should not happen to begin with or be caught and corrected".
  A record can be in several parts, the check knows it, a part's line may only say what the part is, and a roadmap with findings comes back to the session a second time.
- 2026-12-02 09:19, on a chat that sat between guiding and asking: "it sometimes felt like the chat wanted to reach a conclusion quickly even when I said lets discuss no discussion followed and it was just one more question or even simply a non confirmed/open point", and "many questions can be very fine, especially if they concern details that can be answered quickly/easily."
  The instructions had forbidden a question in a reply and made every question an open point; a discussion is now a thing a session can do.
- 2026-12-02 09:09, on the roadmap proposal as a line in the chat: "when the conversation goes on the proposal becomes outdated and scrolls up. It seems too important/central for this chat to be something that just scrolls away."
  Asked where it should stand (HOME-1), she took the right panel, and added: "Should it be C if the right bar is collapsed because of a small window? Possibly collapsible too there?", which is the pinned card.
- 2026-12-02 09:02, on a chat's address that named the project twice: "why is the chat url built the way it is?", and then "would it make sense to start with a `projects` part in the url?"
  Built at her "fix the addresses".
- 2026-12-01 16:32, on a roadmap proposed while a point of one of its parts was open: "a roadmap should not be shown as suggested while parts of it need more information (as that might change what the roadmap is)."
  Left at her "Not now" that day, and built on 2026-12-02 at her "Implement those points first".
- 2026-12-01 16:26, on a turn that still runs: "it's a bit confusing when something is shown and I try to interact with it but the turn is not yet over so something new comes along and the ui shifts."
  Asked which of three ways (TURN-1), she took: live but read-only until the turn ends.
- 2026-12-01 16:22, on a record held although it said what she had chosen: "see the automatic check there, why was that decided that way? I explicitly answered that above"
  The check had judged the session's reasoning, not her answer; such a finding no longer holds a record.
- 2026-12-01 16:17, on two open points with "Both" as a third answer: "both of these could be multiple choice instead of three answers"
  A choice that joins others is refused, so the session gives a point that takes several.
- 2026-12-01 16:01, on what a session adds to her words: "would it make sense to mark something as confirmed "a database" with an open question "which"? not everything might have to be settled right there and then."
  A record keeps to her words, and the rest is an open point that can wait for its part's plan.
- 2026-12-01 15:56, on a real chat under the new checks: "how come some of the points are now unconfirmed and some are confirmed?"
  An answer now counts as her words together with its point and its choices.
- 2026-12-01 15:43, on the project's name, which only a session's proposal could change: "Can I also manually change the project name?"
- 2026-12-01 14:45, after a real chat of hers was read back: "I'm also wondering if more things could benefit from an automatic review step."
  Records in her words, open points, and the reply are checked now, and every run of the roadmap's check is kept.
- 2026-11-30 12:04, on the three looks (PROTO-2): "Console, but I like the option generally to be able to change the look/theme".
  Console is the default; the look and scheme switch stays as part of the product, no longer a prototype control.
  The switch stands in the rail, after Settings, and lies over no page.
- 2026-11-30 15:01, on the board in columns: "I don't think this horizontal layout works very well.."
  Stacked as rows first; after "What's the exact purpose of the board screen?" and her "I agree" to an overview by attention, the place is that overview.
- 2026-11-30 15:02, on a session's steps drawn with text marks: "I don't particularly like this styling."
  They are a checklist with icons now, under a heading with a bar of one segment per step.
- 2026-11-30 15:03: "The group headers in "sessions" need to be reworked".
  Shorter titles, each with the state's icon and a rule in its colour; what bothered her is a guess.
- 2026-11-30 15:04, on the New button in the list head: "that button there looks a bit.. misplaced?"
  It sits at the right edge of the list head now and says "New session".
- 2026-11-30 15:14, on Settings with its areas as chips: "the area selection in settings needs to work differently, chips are not the right way to do that."
  The areas are a list at the left of Settings now, each with a line on what it holds.
- 2026-12-01 13:45, on the to-dos under the roadmap: "it's not clear how the todos there work or how one would want to interact with them."
  The agent's proposal: a to-do is only something the person does outside lodge, on a part, ticked with a line on what came of it, which the session turns into a record.
  Her answer (13:50): "I would rather have to get there during working and not synthetically".
  The to-dos stay as they are, undesigned, until work on a real project brings up a case.
- 2026-12-04 16:52 to 16:55, on the two links of a roadmap row:
  "\"open plan\" and \"open planning\" is quite confusing as to what the difference there is and why it's called that way."
  "Why is the chat not just in the plan page?"
  On where the chat sits in the page: "I guess where it would be could depend on the page size?"
  The chat was in the plan page already, as a column from 900 px and as a tab below that; the agent had said otherwise.
  Now a plan has one address: its page, with the chat as a column from 1100 px and as a drawer at the lower edge below that.
  The planning chat's own screen is gone, its old address opens the plan's page with the chat open, and a roadmap row has the one link "Open plan".
  Where the session waits and the pause of planning moved to the head of the chat in the page.
  Not seen: the mark for new messages on the closed drawer, since no session wrote during the test.
- 2026-12-04, on the page of a plan whose detail questions wait to be sorted, 712 px wide: "review the currently open screen for usability and how it looks and displays information and such", then "more?", then "fix all".
  The agent's two passes named 26 things; these are the agent's findings, not hers.
  What changed: "Confirm the list" stands in a bar above the two columns that stays in sight while they scroll, and the shorter column stays in sight beside the longer one.
  A question card shows the question in bold, the answer the session would pick with its reason, and the other answers behind a fold; a card that can be dragged has a grip.
  The buttons of the cards are the application's buttons, no longer the browser's.
  The links to the sections are chips in the order of the page, and the one that waits says so.
  The strip of stages keeps each name, mark, and line on one row, its legend names only the marks it shows, and a contract that is written and not proposed is a "Draft".
  A section with nothing to show yet is one small line, and the line of a plan check that finds nothing is gone, as are "Agent: Claude Code", the count beside "Yours", and the "More" menu that held nothing.
  The switch of looks moved from over the page into the rail.
  The chat's bar is lower, its drawer is as tall as the chat up to the old height, and its head says "Asks for your go at:" for the setting of where the session waits.
  The area for questions that fit no other is named "Other" (shown after the next restart of the server).
  A reference is never smaller than the small text size, and the browser's tab names the page, its place, and the project.
  Two findings turned out different from what was reported: the chat field's placeholder was not too faint but cut off, since the field measured its height while the drawer was closed; and "Say something about this" was reachable by touch, but lay over the text there, so it now stands under the text where nothing hovers.
  The text judge failed "Asks for your go" for the word "go"; it stays, since "Give the go" is the word of every such button.
  Not seen: dragging a card (the button was used), the page on a screen that cannot hover, and confirming the list, which would start a session.
