---
id: d-5qxpbm
kind: decision
title: "An agent may relay a person's thread message, current at once and flagged for that person"
scope: process
decided_by: coordinator
date: 2026-11-30T00:18:30+01:00
changes:
  - {entry: s-paf12c, action: edit}
  - {entry: s-pyr5rx, action: edit}
replaces: [d-2v8vtk]
work_item: "docs/superpowers/plans/2026-11-02-lodge-server-store.md"
quote: {text: "Review this yourself and if you think it's good apply it.", where: "lodge build session", when: "2026-11-30T00:14:10+01:00"}
numbers:
  - {value: "1", handle: "docs/superpowers/plans/2026-11-02-lodge-server-store/questions.md, STORE-1"}
---

An agent may relay a person's words into a thread through `relay` as act `message`, with where and when; by default the message is current at once, written `by` the agent with `for: <person>`, and flagged in that person's list until confirmed or reversed; a message a person writes signed in under their own name is not held, and one person writing under another's name is refused.
Confirm writes the person's own message in the same thread confirming the agent's message; Reverse writes a withdrawal message by the person with their reason, and does not undo sessions that read the earlier message.

## Reasoning

Asked as STORE-1 (`docs/superpowers/plans/2026-11-02-lodge-server-store/questions.md`), with option C added by the coordinator in the session: a relayed message held for the person's approval, as SRV-2 (d-zzfmj2) holds a decision drafted in a person's name.
The author answered "C".
It replaces the planner's default d-x6vaw8, which refused a relayed message outright.
The later held and flagged rule (AU-1, section 4 of the step 5 plan) changes this earlier held relay to an act current at once as the agent's, flagged for the person; Confirm writes the person's own message beside it.
