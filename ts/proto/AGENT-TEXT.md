# Instruction texts in the prototype

Every text a model reads as instructions is judged against the rules in devflow's `agent-text.md` (https://github.com/Kiibou-chan/devflow), by a judge that reads devflow's `agent-text-judge.md`.
The author asked for this on 2026-12-05: "run a text judge over all text that is used as instructions to a subagent".
This file names the prototype's instruction texts and its own writing rules, for the judge's dispatch.

## The texts

- Instruction files the sessions read: `SESSION-CHAT.md`, `SESSION-PLAN.md`, `BUILD-SESSION.md`, `BUILD-CHAT.md`, `MERGE-SESSION.md`, and `TALK-RULES.md`.
- Tool and parameter descriptions: `server/chats/toolList.ts`, `server/chats/shapeTools.ts`, `server/chats/roundTools.ts`, `server/chats/buildTools.ts`, and `server/builds/tools.ts`.
- Tool answers and refusals: the `refuse` and answer strings of those tools and of `server/chats/desk.ts`, `server/builds/desk.ts`, and `server/talk/desk.ts`.
- Text the server writes for a session: `server/chats/turns.ts`, `server/chats/buildNotes.ts`, `server/chats/runNotes.ts`, `server/builds/briefs.ts`, `shared/buildWake.ts`, `server/talk/brief.ts`, `server/talk/seat.ts`, and the judges' prompts in `server/chats/judge.ts`, `server/chats/planJudge.ts`, `server/talk/check.ts`, and `server/builds/checks/`.
- The repository's agent definitions in `.claude/agents/`.

## Writing rules of this project

The hard rules in the repository's `CLAUDE.md`: British English, no em-dashes, the Oxford comma, one sentence per line in Markdown files, and nothing personal, since the repository is public.
A text for a session names the person it works for "the author", and "they" where a pronoun is needed (`SESSION-CHAT.md`).
The author approves; a text never calls the author's approval a "go".
A piece of a plan is a "step", never a "row".
