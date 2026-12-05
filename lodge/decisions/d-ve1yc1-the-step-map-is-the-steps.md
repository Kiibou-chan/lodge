---
id: d-ve1yc1
kind: decision
title: "The step map is the steps as full cards in rows"
scope: product
decided_by: coordinator
date: 2026-12-05T18:25:14+01:00
quote: {text: "Ah, that's nice, but also not what I meant. I meant the map for the shape of the code. I like it anyways.", where: "Claude Code session on the lodge prototype, answering a mock of a plan's steps as full cards placed in rows by what each needs", when: "2026-12-05 18:24"}
---

A plan's steps are shown once, as a map of full-size cards: each card holds the step's title, state, contract lines, what it delivers, and when it is done, and sits in the row after the last step it needs, with a line from each step it needs directly.
No separate list of the steps and no shrunken map remain.

## Reasoning

The step map was a small drawing fitted to the column's width, its cards too small to read, with the same steps listed again in full beneath it (`ts/proto/web/screens/planpage/StepLanes.tsx`).
In full-size cards placed by what each needs, the order of the steps and which can be built side by side read at a glance, and each step's text appears once.
A line a step's other needs already imply is left out of the drawing; the card still names every step it needs.
Recorded under the coordinator's role with the author's words, for the author to confirm (d-r709aj).
