---
id: d-km7ve4
kind: decision
title: "An agent records a person's words as its own decision for that person to confirm"
scope: process
decided_by: coordinator
date: 2026-11-30T00:18:30+01:00
changes:
  - {entry: s-yenn11, action: edit}
replaces: [d-znagqe]
work_item: "docs/superpowers/plans/2026-11-02-lodge-server-store.md"
quote: {text: "Review this yourself and if you think it's good apply it.", where: "lodge build session", when: "2026-11-30T00:14:10+01:00"}
numbers:
  - {value: "3", handle: "s-yhppm5, its title"}
---

An agent's add with a decision naming a person in `decided_by` is refused, with the instruction to record it under the agent's own role with the person's quote; it is current at once as the agent's decision, has no held row, and waits in the person's list as a decision to confirm.
The person confirms it with `lodge confirm`, whose confirmation decision makes it read as theirs; reversing it requires a replacing decision.

## Reasoning

The later held and flagged rule (AU-1, section 4 of the step 5 plan), the coordinator's ruling 9, and call 31 replace the earlier whole-add hold under SRV-2 (d-zzfmj2) with the agent's own decision carrying the person's quote.
The decision uses the existing confirmation path, so no held row supplies a second way to make it the person's.
Old `held` events still replay and can be approved or declined as before (step 5 plan, section 8).
Cost if wrong: none to data; a held path for new decisions would be a second confirm path.
