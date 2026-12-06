---
id: d-p2qgh8
kind: decision
title: "Each task runs the build loop"
scope: process
decided_by: author
date: 2026-12-06T12:40:41+01:00
quote: {text: "Then we put in the loop", where: "lodge prototype session, chat", when: "2026-12-06T12:28:34+01:00"}
---

Each build task runs the build loop: a Codex builder and Codex code and documentation judges held open, judging each new commit range; a commit with a `Fixes:` trailer is only rechecked; at the task's end a Codex plan judge and a Claude Sonnet review read it whole; one answer round if a finding is open, a second only for an Important one, then escalation.
CLAUDE.md describes the loop on its own; devflow's `build-loop/build_loop.py` is one runner.

## Reasoning

A trial on a three-step library compared this loop with a Codex builder whose Sonnet judges re-judged every commit in full, both at medium effort and under the same rules.
The loop cost a little under a third as much and finished faster, with one answer round per step against up to two, and left no Important finding open where the other left four.
A blind measure by a Codex judge and by a Claude judge found the two builds equal within the noise between those judges.
The saving comes from rechecking fix commits instead of judging them anew, and from judges whose rulebook is read once and then cached.
The loop refines how Codex is used under d-bc5jk7 and leaves the rest of that procedure as it is; the task session of d-hpds8j runs it.
The author chose a description in CLAUDE.md that stands alone over a pointer to devflow, so that lodge's process does not depend on a private repository.
