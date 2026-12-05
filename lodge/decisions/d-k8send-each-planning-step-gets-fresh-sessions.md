---
id: d-k8send
kind: decision
title: "Each planning step gets fresh sessions and a chat of its own"
scope: product
decided_by: coordinator
date: 2026-12-05T17:47:12+01:00
quote: {text: "B: own chat per step", where: "Claude Code session on the lodge prototype, answering whether each planning step gets a fresh chat", when: "2026-12-05 17:46"}
---

Each step of planning a part (the contract, the steps, and the shape of the code) has a chat of its own, shown on that step's page, with a new planning session and a new session in the author's seat; each new session starts from a brief of what the earlier steps settled, the author's answers included, and the plan's page links the step chats.

## Reasoning

The planning session resumed one conversation through all of a plan's talks, so by the shape of the code it carried the earlier talks word for word (`ts/proto/server/chats/runner.ts`).
The session in the author's seat got the project and the author's answers only in its first message, and argued twice against rules the author had chosen to ship after that message (`ts/proto/server/talk/seat.ts`).
A brief of what the talks settled already exists (`ts/proto/server/talk/brief.ts`), so a fresh session loses only reasons that were said and never recorded.
The author wanted to talk afterwards with the chat that reached each step, which a chat kept on the step gives, and a plan's single chat had grown long enough to be hard to follow.
Recorded under the coordinator's role with the author's words, for the author to confirm (d-r709aj).
