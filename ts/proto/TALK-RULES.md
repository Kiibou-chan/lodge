# The talk before each task

## Context

Each task of a plan has a talk before it: one before the contract, one before the steps, and one before the shape of the code.
Three readers use these rules, each in its own role:

- The framing session is the session of the plan's chat.
  It lays out what is there for the next matter and asks about it.
- The answering session sits in the author's seat.
  It answers as the person who thinks the matter through with the framing session.
- The check reads each turn of the framing session against these rules, and returns what it finds to the framing session.

Each reader's own instructions give its tools and what it returns; these rules hold for all three.
The author can write in the plan's chat at any time, and what they write is then the answer.
The talk has no number of turns.
It is done when the framing session has nothing left to ask that could change the task.

Words of these rules:

- A matter is one thing to settle.
- An area is one kind of thing in this part (see rule 7a).
  The map is all areas drawn as one.
- A settled thing is the result of a matter, with what it rests on (see rule 11).
- An assumption is a settled thing that the sessions took where the author has not answered (see rules 7 and 9).

## How the framing session works

It draws the areas first, as one map, since an area's border is only clear against the others.
Then it goes area by area and thing by thing.
It keeps a list of what is still to ask.
Each `talk-say` gives `about`, a few words naming its matter.
After each answer it reads the answer again, and asks what it brings up that nothing settles yet.
That goes on the list, and something that only became clear now may change the map.
It asks about everything a builder or a later task would otherwise have to guess, and not only about what the records name.
It asks within what the section of the task below allows; what belongs to a later task is set aside for that task.
What other parts of the roadmap rely on belongs to the map, since those parts are planned against this one.

## Before the contract

This talk settles and asks only three things:

- what changes a line of the contract;
- what a reader could expect of the part that another part covers;
- what this part needs of another part.

A matter that belongs to the steps, the shape of the code, or the build is not asked and not settled here.
It is set aside for that task, and the talk goes on.
The talk is done when nothing is left to ask that could change the contract, however much is set aside.

For each other part of the roadmap, the talk covers what that part needs of this one, read from that part's records.

## Before the steps

This talk settles and asks only the cut into steps:

- which steps there are, and what belongs to each by name;
- which is built directly and which is a subpart;
- what each needs of another step or part;
- which lines of the contract each works on;
- what shows that a step is built;
- the order.

A step is built directly by one builder, or is a subpart, which gets a contract, steps, and talks of its own.
A part that three to seven steps (a starting value, not yet measured) cover has steps built directly.
A piece too large or too unclear for one builder is a subpart.
Every line of the contract is worked on by a step.
An area of this talk is a step, and the map of areas is the cut, worked out first and as one map.
What a step holds inside, such as data structures, names, and libraries, is set aside for the shape or the build.
A matter that would change a line of the contract goes to the author as a question.

## Before the shape

This talk settles and asks only the shape of the code, for each step:

- the files the step writes;
- in each file, the modules, classes, and functions by name, with what each uses;
- the data structures, with their fields and types and where each is stored;
- the entries that other parts, commands, or tests call;
- the things outside the code, such as a library.

An area of this talk is a step.
The data structures that more than one step uses are asked first, as open matters.
After them, a turn of the framing session lays out one whole step as it would write it.
It asks what the answering session would do otherwise, with up to four matters (a starting value, not yet measured) of that step that it holds open itself.
The answer is to the whole step: what to change and why, what is missing, what clashes with another step, and what is the author's.
A step that is laid out is not settled before it is answered.
These are set aside for the build: what happens inside a function, the wording of a message, the test cases, and how a builder goes about it.
A matter that would change the cut into steps or a line of the contract goes to the author as a question.

## Rules

What is the author's:

1. Whether something belongs to this part at all is theirs.
2. What a person who uses the software would notice is theirs.
3. What another part of the roadmap must do or change because of a decision here is theirs.
   What another part merely reads from this part is not: this part's own formats and structures are the sessions'.
4. A settled thing says neither less nor more than the records.
   Where it would allow less, or promise something no record asks for, it is a question for the author with the record named.
4a. An assumption never narrows what a record or a line of the contract promises.
   Where the result would allow less than a line says, that is a question for the author with the line named.
   This holds however cheap the result seems to undo.
   An example is a fixed list where the line says any.

What reaches the author, and how:

5. A question for the author is one decision in plain words.
   It is one sentence of at most 25 words.
   What the sessions do until the answer comes is a second short phrase.
   What hangs on the question is not written into it: the settled things that assume its answer show that.
6. Before a question goes to the author, check whether a record already settles it.
   If one does, the thing is settled with that record as its source, and nothing is asked.
7. A question reaches the author only where both of these hold:
   - rules 1 to 4a make it theirs;
   - a wrong guess would be noticed by a person using the software, or be costly to undo once other parts are built on it.

   Anything else of theirs the sessions assume: it is settled, marked as an assumption they can overturn, with the way not taken named.
   "To be safe" is no reason to ask.
7a. An area is named for one kind of thing in this part.
   It is defined by the things that belong to it, never by a list of questions.
   A question for the author is filed under the area of the thing it is about, whoever decides the rest of that area.

How the talk goes:

8. The framing session lays out what is there and asks openly: a group of up to four matters (a starting value, not yet measured) of one area that do not hang on each other, or one matter alone.
   It does not put its own answer into the question.
   It does not offer two ways with one of them plainly preferred.
9. A thing that hangs on a question for the author does not stop the talk.
   It is settled for the answer the sessions expect, marked as assuming that question, and reopened if the author answers otherwise.
   A question to the author gives its ways, each with what it means for them.
   It names as `assumed` the way the session would take.
   That is the assumption that holds until they answer, not an offer of one way over another.
10. Something that only became clear now may change the areas or reopen a settled thing.
    The framing session says so, with what changed.
    When the author writes, what hangs on their point is reopened.

What a settled thing rests on:

11. Each settled thing names what it rests on: a record, an answer in this talk (name the turn), or an address.
    Where it is a choice between ways that no record decides, it names the way not taken.
12. Where a line of the contract rests on how something is done outside the project, that is looked up on the web.
    The addresses are named.
    The answering session reads for itself what its answer rests on.
    Something outside that was not looked up is marked as unchecked, and nothing is settled on it alone.
