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

## Not walked yet

- The merge and what "done" leaves behind.
- Coming back after a day.
- An idea in a project that already has records it may contradict, which is the daily case.
- The import start, with gloss as the example.
- Several projects in one day, and what "all projects" shows.
- A plan that turns out mistaken halfway through its build.

## Next

1. Read real plans for a shape of the plan page: lodge's own under `docs/superpowers/plans/done/`, then gloss's at run time from outside this repository.
   What to look for: how many tasks a plan has and how many depend on each other, whether dependencies are stated or implied by the order, how many findings and rounds a task takes, and what she looked up in a ledger while a build ran.
2. Walk the six open parts above, one at a time.
3. Rebuild the prototype from the walkthrough: the chat as the start of a project, records as cards in it, the plan's page, and the mock's view.
   Step 6 of the earlier plan, the workflow view and its editing, comes after that under Settings.
