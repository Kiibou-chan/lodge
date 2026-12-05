---
id: d-7cpxa4
kind: decision
title: "Building is a stage of its own after planning"
scope: product
decided_by: coordinator
date: 2026-12-05T14:06:56+01:00
changes:
  - {entry: s-bnbdyw, action: create}
quote: {text: "It makes no sense to me that building is part of planning. Planning is.. well planning and ends with a finished plan. Which is then built.", where: "Claude Code session on the lodge prototype, after asking whether building is its own thing compared to planning", when: "2026-12-05 14:05"}
---

Planning ends with a finished plan, and building is a stage of its own that starts from it.

## Reasoning

In the prototype, building hangs off the plan: "Start building" sits in the part's plan on the roadmap and in Overview (`ts/proto/web/screens/plan/BuildStart.tsx`), and the plan's page shows the build's board (`ts/proto/README.md`, "What is built" of the planning section).
The author reads planning as ending with a finished plan, which is then built.
The default workflow already has `plan` and `build` as separate steps (s-0tn1e8), though the workflow as a whole is named `plan`.
Recorded under the coordinator's role with the author's words, for the author to confirm (d-r709aj).
