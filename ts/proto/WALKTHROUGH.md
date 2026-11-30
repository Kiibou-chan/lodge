# How working with lodge should go

A walkthrough from the author's seat, written down on 2026-11-30 so that the interface is designed from how she works and not from the server's objects.
Her idea: "I think it might help to write down how a workflow with this tool should look like and continue the design from that."

What she said is quoted.
Everything else is the agent's reading or proposal, and waits for her to use it and react.
Nothing here is a decision record yet.

## The workflow in six steps

1. **Talk.** Everything starts in a project's chat.
2. **Records form as she talks.** They appear as cards in the conversation.
3. **Work is proposed from the chat.** A plan, a task, and any action with an effect ask her there.
4. **A plan starts at its mock.** Sketches happen in the chat; the mock has its own view, with her go beside it.
5. **Then it runs without her.** Plan, reviews, fixes, and the build of its tasks, shown on the plan's page.
6. **She is pulled in for five things only**, through Waiting: a session's question, a third fix round, a finding that needs her ruling, a session gone silent, and the go at merge.

What the places are for, following from that: the chat is where work begins, Waiting is where it calls her back, the plan's page is where she watches, and Records is what came out of the talking.

## Two starts

"I guess there are two different starts. One is a wholly new empty project and the other is a project import."

- **New**: nothing exists yet, not even a repository.
- **Import**: a project that already has code and history, and maybe records or a queue, as gloss has.

The first start matters and is walked first: "the very first start is also something important. And something I think would need the general chat."
The import start is not walked yet.

## A new project

### It starts blank, in its chat

"I would probably start brainstorming it in the chat."

On naming it first: "would it make more sense to just open a blank project and not even have to fill in one there. Maybe that would be nice... it could get a default dated name?"

So: one action, New project, and she lands in its chat.
The project has a dated default name, such as `new 2026-11-30`.
Nothing floats outside a project, so there is no chat without one.

What follows from it (the agent's):

- A project needs a fixed ID underneath and its name as a label; today the name is the key, in every address and in the server's storage.
- A project that never got past its chat needs a way to be discarded.

### The chat can do everything

"a chat should be able to rename the project (suggest renaming it with the author confirming the action). Generally every action in lodge should be able to be started by a chat either directly or through an author confirm."

The server has one API for the interface, the command, and agents, and already has proposals in two forms: a held draft and a relayed act.

Not settled: which actions a chat may do directly and which need her confirm.

### What the brainstorm leaves behind

"There would probably be record made on the general design and purpose of the software and the next step might be either mocking or already starting with some dev task."

The agent's reading, which she did not object to:

- "A record on design and purpose" is several records: decisions quoting her from the chat, and the entries that follow from them.
- "Mocking or a dev task" is the two task kinds: a plan starts at its `mock` step, a plain task at `build`.
- Setup arrives when it is first needed: the first task that builds needs a repository and a machine, and the session proposes them then.

### Records as she goes

On when the session writes things down: "as we go I would say."

On how they show: "that should ideally be shown inline in the chat with nice interaction on it. Maybe for a bigger screen also with a layout around the chat where I can see an outline and things we recorded all on one screen?"

The layout proposed for a wide screen, three columns:

- **Left, the outline**: the topics the brainstorm went through, written by the session; one click scrolls the chat there. Below it, what is still open.
- **Middle, the chat**: a proposed record is a card where it came up, quoting the words it rests on.
- **Right, what was recorded**: everything this chat produced, by area, each marked confirmed or open, and the work it proposed.

On a phone the two side columns open as sheets from two buttons.
The same layout would serve a task's session, with the task in the right column.

She saw the likeness: "that's again a bit like what gloss is doing with margin information.. interesting."
gloss anchors threads to a place in the text; here records anchor to a place in the conversation.

### Confirming

"I would not want to have to specifically confirm every item. But some sort of confirmation step does make sense, maybe? Depends on the information I guess.."

"But maybe during the process I would (hopefully) read what comes up and correct it if it's wrong. Or confusing."

So reading is the confirmation, and correcting is the only thing that takes an action.

What the agent built on that:

- **Her own words, restated**, stand at once; the card shows the quote.
- **What the session inferred or chose itself** is recorded as unconfirmed and marked, and nothing blocks.
- **Actions with an effect** (rename, create a plan or task, start a session, create a repository) ask each time, inline.
- **Correcting costs one move**: she says it in the chat and the session rewrites the card where it stands, or she edits the card.
- **"Wrong" and "confusing" are two moves**: the second marks a card as unclear without her saying what it should be.
- **The page knows what she has seen.** Seen and not corrected stands, and a review before the first work starts shows only what she has not seen and what changed since.
- "Seen" is weaker than "confirmed", and a record should say which it is.

### Threads on cards

"should there be threads on the cards themselves? Like in gloss?"

Yes: a card is a record, and a record can already carry threads, each opened as a question, a doubt, or a concern.
The thread folds open under the card, the same session answers it, and it stays with the record on its page in Records.
"Wrong" opens a concern and "confusing" a doubt.
The card's thread is for that record; the main chat moves the brainstorm on.

## A chat an agent could have made

Her test for everything the chat shows (2026-11-30): "this should be replayable with an actual agents given the lodge tools it gets and all of the interactions should make sense in context for me and for an agent."

So a chat is a list, in order, of what was said and of each call to lodge that she or the session made in it, and the page draws the chat from that list alone.
A session that reads the list back knows everything the page showed her.

The calls the prototype's chat uses, as the agent proposes them; the list is hers to cut down.

| Call | By | What it does | In lodge's server today |
|---|---|---|---|
| `add` | session | Adds a decision with the entry it creates; with her words as its quote it is confirmed as hers, without them it stays the session's and unconfirmed | Yes |
| `confirm` | her | Confirms a record | Yes |
| `ask`, `reply`, `close` | either | A thread on a record: open it, answer in it, resolve it | Yes |
| `propose` | session | Names an operation and its arguments, and waits for her yes; nothing happens before | Partly: a held draft and a relayed act exist, a proposal for any operation does not |
| `answer` | her | Yes or no to a proposal; on yes the server runs the named operation and notes what it made | Partly, with `propose` |
| `heading` | session | Heads the stretch of the chat that follows; the outline lists the headings | No |
| `open-point` | session | Notes one thing the chat has to settle, with the answers the session sees; its ID names the point | No |
| `respond` | her | Her answers to open points, sent together; a point she skips stays open | No |
| `settle-point` | session | Settles a point that no record settles, with a reason; a record settles points through `settles` on `add` | No |
| `stop` | her | Stops the reply that runs | No |
| `part` | either | Names one part of the project, with one line on it, whether it needs a mock, and the earlier records and points that belong to it; its ID names the part | No |
| `parts-withdraw` | session | Takes back the parts it named before the person's go, to name them again after a check of the roadmap | No |
| `part-edit` | either | Changes a part's name, its line, or whether it needs a mock, in place | No |
| `place` | either | Puts records and open points of the chat into a part, or out of every part | No |
| `part-move`, `part-set`, `part-plan` | her, and `part-move` the session too | On the roadmap: puts a part before another, moves it to later or drops it or takes it up again, and creates its plan | No; the plan itself is `task-new` |
| `todo`, `todo-done` | either, her | Notes something to do that is too small for a plan, and ticks it off | No |

Three things are not calls:

- **The conversation itself.** The server stores no messages; a chat needs them kept, with the calls between them in order.
- **What she has seen.** The page reports which records were on her screen; a session can read that, and nothing else writes it.
- **What she does beside the chat.** Confirming a record or writing in a thread on one happens on the record, not in the chat, so the server notes it in the chat's list where the record came from it. In the chat it shows as a quiet line.

Two things a chat needs that are not calls of the session either:

- **Going back.** She takes the chat back to just before one of her messages; the session's calls since are undone and its conversation continues from the turn before. lodge cannot take a record back, only replace it, and its events are never deleted, so this is the largest gap: the prototype copies the project's rows and puts the copy back.
- **Resuming.** A chat is there again after the server restarts, and its session continues its conversation. The prototype keeps the list, and the conversation each turn left, in a file.

Operations a proposal names in the prototype: `roadmap` puts the parts the session named on the roadmap and has no counterpart; `task-new` exists; `project-rename` does not, since a project's name is its key; the prototype moves the project's rows to a project under the new name, and a first name that is only a date makes a rename the usual case.

Not designed: when a session sets or changes a heading, whether she can set one, and whether a session answers in a record's thread or in the chat.

## A plan, from mock to merge

### The mock

"mocking should have a separate place I think? that's something that needs domain specific tooling/views."

"Although showing small visuals like is also possible here in the chat should be possible in the general chat?"

Two things:

- **A sketch in the chat**: a small visual inside a message, thrown away unless she says otherwise. A control on it keeps it as the plan's mock, as its first version.
- **A mock in its own place**: opened from its plan, shown as what it is (a rendered page, a runnable interface, text), with threads pinned to spots, versions side by side, and the go beside it.

A sketch is agent-written HTML or SVG inside a page where she is signed in, so it has to run walled off from that page.

Not answered: which kinds of mock she expects to judge there.

### Not "artefacts"

"Does it make sense to bunch it under "artefacts"?"

As storage, yes: a mock, a plan, a review, and a report are each a versioned file on a task that a step takes or gives.
As something she sees, no: each is shown by its role, at the step where it matters, in a view made for it.
A review is a list of findings with a severity that decides whether the step passes, not a file name.

### While it runs

"being able to view each session working and know what it's currently doing (again, like the gloss plan overview in the chat, but also on a more detailed level what's actually currently happening) would be nice. Having a nice visual of a plan (that's not just a markdown page) would be nice, and seeing what reviews find and what's done with that, etc."

Asked to think it through, the agent proposed one page per plan with three layers:

- **Now**: one line per live session with its task, its step, what it is doing this minute, and how long since it last reported; a line opens to the session's own steps and its last few actions.
- **The plan as a drawing**: its tasks as boxes in the order they can be built, with lines for which needs which; during the build the same boxes carry their state.
- **Findings**: each review finding with its severity, the spot it is about, and its fate: open, fixed in a round, rechecked, disputed, or parked as minor.

And beside what she asked for:

- **Since you last looked**: a short account of what happened while she was away.
- **Controls on the plan as a whole**: hold further starts, stop a session, send one a message.
- **Cost**: a running total of the sessions' usage per plan.

On the drawing: "Something like this for a rough overview would be nice. But I think we would have to look at real and larger plans to find a good shape for this."

What the server lacks for this:

- What a session is doing at the level of files and commands; today it reports a status line, its steps, and a heartbeat, and a cloud session reports only when it stops.
- Which tasks a task needs first; the model has parent and child only.

## Two kinds of plan

From her first real chat, which ended in one plan for the whole project that opened at a mock step (2026-11-30).
"I guess there's also a difference for a plan about the whole project (like what would happen now) and a plan for a specific item, right?"

Her account of it: "Every project I did so far had its first plan in some broad overview shape and then that was slowly turned into smaller tasks and plans and implemented. Here and there it can happen that another of these higher level plans is needed, for example for a bigger restructuring, so it's not a one off kind of thing. And the results of these plans shape the project differently than implementation plans."

What lodge has today: one kind "plan" with one list of steps per project, from mock to merge, and a step that must leave what it names; nothing varies per plan.
lodge refuses to move a plan past its mock step without a mock.

Where it went the same day, as the agent's proposal with her answers:

- The higher-level plan is not a task with steps. It belongs to the project and forms in the chat as **parts** in an order, recorded the way decisions are, one line where each came up.
  lodge refuses a plan under a plan ("a plan has no parent; tasks nest one level deep"), which is one reason.
- Her next question: "where and how the results of this plan would be displayed, as it's effectively then the roadmap of the project and everything down the road would interact with that in some way."
- ROAD-1, where the roadmap lives: Overview becomes it ("A I guess?"). Its top level is the parts in order; sorting by attention stays as a second view.
- The place is also the hub for later changes: "the central hub for later additions/changes to the roadmap, order of points, todos etc."
- A sketch shown in the session, to which she said "I think that's a good start": a part's row with a drag handle, number, name, state, and counts of settled records and open points; unfolded, its plan with the plan's step, what was settled, and its open points; "Plan this part" on a part without a plan; a mark "needs a mock" on a part; parked and dropped parts folded under the list; a flat list of to-dos under the parts, each tagged with a part or none; and two views, "Parts" and "By attention".
- A part's state comes from its plan: not planned, then the plan's step, then done.

Built the same day as a first version; what is there stands in the README under "The roadmap: parts of a project, in Overview".
A change she makes in the hub reaches the session as a call of hers in the chat's list.

Open: how a plan for a part without a face skips the mock step, whether "Plan this part" is her act or the session's proposal, and how to keep an open point, a to-do, and a task visibly apart.
A second plan workflow without the mock step is not possible in lodge as it is: a project has one list of steps per kind, and the kinds are fixed to plan and task (`src/core/tasks.ts:4`).
Later, not in a first version: which part depends on which, milestones, dates.

## Not walked yet

- The merge and what "done" leaves behind.
- Coming back after a day.
- An idea in a project that already has records it may contradict, which is the daily case.
- The import start, with gloss as the example.
- Several projects in one day, and what "all projects" shows.
- A plan that turns out mistaken halfway through its build.

## What lodge's own plans look like

Read on 2026-11-30 from the nine finished plans under `docs/superpowers/plans/done/`, for the shape of the plan's page.
The figures are counted from the plans, their ledgers, and their folders.

- **Size**: a plan has 9 to 17 tasks; none is small enough to need no drawing, none is too large for one screen.
- **Dependencies come in three forms.**
  The first two plans give an ordered list and imply the order.
  The four plans of the server's first build step give a table with a column for what a task waits for and a lane; three or four lanes, each a chain, with a few joins across lanes.
  The three latest plans give waves: four to seven waves of one to eight slices, where a slice needs only earlier waves, and the coordinator merges after each wave.
- **Two outlines follow**: long and thin (the store plan: 17 rows, 12 deep, at most 3 abreast), and short and wide (the workflows plan: 5 waves of 1, 8, 4, 3, and 1).
- **A task is itself a small sequence**: brief, build, report, review, fix round, recheck.
  In the store plan 11 of 15 tasks took one fix round and none took two; across the plans a third round never happened in a task.
- **Findings are mostly minor, and minors move.**
  The store plan's 15 task reviews found 1 Blocking, 17 Important, and 88 Minor.
  A minor is usually parked and handed to a named later task ("taken by Task 8"), so a finding's fate can point at another task.
- **The plan has its own rounds before any task is built**: two reviews (in the store plan 16 Important and 19 Minor between them), then up to five fix rounds and four rechecks.
- **And rounds after the last task**: a whole-branch review, one or two fix waves, and a final check.
- **Steps without a builder**: setup, merges, and checks with real binaries are the coordinator's, and show up as tasks or between waves.
- **Rulings**: a ledger records 13 to 55 of them, most with a decision's ID.
- **A level above the plan**: the server's first build step was four plans built side by side, each waiting on merges of the others.
  The server's model has a plan and its tasks, two levels.
- **What waits for her is collected at the end** of a ledger ("Open for the author"), and questions to her sit in a file of their own.

What follows for the drawing (the agent's):

- Bands from top to bottom, one per wave or per depth, with lanes as columns; this holds both outlines and fits a phone.
- Lines only where a task waits for something other than the band above.
- A box shows where the task is in its own sequence and its count of open findings.
- The plan's own review rounds and the closing rounds are bands too, above and below the tasks.
- A parked minor is drawn at the task that will take it, not only at the one that raised it.

Not known: what she looked up in a ledger while a build ran.

## What a plan holds, and at what distance

Beside its tasks and their order, a plan of lodge's own holds: its goal and scope, the calls made beyond the specification, the questions and calls that wait for her, constraints for every task, a focus for reviewers, the names it takes from and gives to other plans, a done criterion per task, the review findings with where the plan answers each, and what the build changed against the plan.
Its ledger holds a line per task (commit, review counts, fix round, recheck, parked minors), the rulings, notes on sibling plans, and what is open for her.

Plans of a second, larger project were read at run time on the same day, from 2 to 41 tasks; nothing of them is kept here.
They add six kinds of content: the state of the code today, conflicts with existing records and corrections to the brief, the rulings each task serves, marks on tasks (may run in parallel, must run last) with a line where the plan may stop early, figures measured before and after, and hard stops and risks.
Three things about size: the largest plans are several sub-plans with a branch each, so three levels; a plan can be held by a neighbour's branch and not by its own tasks; and a plan of two tasks is a page of text, where a drawing would be noise.

Proposed by the agent, and agreed by her on 2026-11-30 as the list to build from ("Yes, add it").

At a glance:

1. The goal in one line.
2. What needs her: questions, rulings to confirm, and flags, each as a count.
3. Whether it is held, and by what: a neighbour's branch, her answer, or a limit.
4. The drawing, from about five tasks up; below that a plain list. Sub-plans fold to one box each.
5. Open Blocking and Important findings.
6. Where it ends: the branch, the line where it may stop early if it has one, and whether the merge waits for her go.

One click away:

1. Rulings and calls, each with the tasks that serve it.
2. Conflicts with existing records and corrections to the brief.
3. Scope: in, and left out.
4. A task: its brief, done criterion, report, findings, and commit.
5. Figures before and after, where the plan measures something.

Out of the way: the state of the code today, the constraints, the reviewers' focus, hard stops and risks, probes, and the full text.

## Next

1. Her reaction to a drawing of one real plan in that shape.
2. Walk the six open parts above, one at a time.
3. Rebuild the prototype from the walkthrough: the chat as the start of a project, records as cards in it, the plan's page, and the mock's view.
   Step 6 of the earlier plan, the workflow view and its editing, comes after that under Settings.
