---
id: d-dcvcsf
kind: decision
title: "A coordinator session builds a finished plan, in a chat of its own"
scope: product
decided_by: coordinator
date: 2026-12-05T14:10:19+01:00
changes:
  - {entry: s-74zz00, action: create}
quote: {text: "B, as it was before there would be a coordinator session for the plan implementation which dispatches task build sessions. The coordinator can also answer questions. Although this does not have to be this way necessarily, but this is what worked on the past.", where: "Claude Code session on the lodge prototype, answering whether a build gets a chat of its own", when: "2026-12-05 14:09"}
---

A finished plan is built by a coordinator session in a chat of its own, which starts a build session for each task and answers the build sessions' questions.

## Reasoning

The author chose a chat of its own for a build over a build page without one, because a coordinator that dispatches task build sessions and answers their questions is what worked before: lodge's own builds run that way (CLAUDE.md, "Build process").
She noted that it need not stay this way, so this records what to build now, not a rule against other ways.
Recorded under the coordinator's role with the author's words, for the author to confirm (d-r709aj).
