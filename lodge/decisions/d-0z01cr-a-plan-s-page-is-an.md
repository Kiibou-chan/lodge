---
id: d-0z01cr
kind: decision
title: "A plan's page is an overview of its stages"
scope: product
decided_by: coordinator
date: 2026-12-05T18:22:03+01:00
quote: {text: "I think that's the right direction", where: "Claude Code session on the lodge prototype, answering a mock of the plan's page as an overview of its stages", when: "2026-12-05 18:21"}
---

A plan's page fits about one screen: what waits for the author with its answer at hand, one card per stage (contract, steps, shape of the code) with its state, who approved it, and a link to its page and chat, a line for the build, and small cards for the talks and the decisions.
Each stage's content and chat live on its own page only.
The author can confirm, from the plan's page, a stage the session approved itself.

## Reasoning

The plan's page stacked the talks, the contract, the steps, the shape of the code, the questions, and what the session read into one column about ten screens tall, beside a chat column that scrolled separately, and the author could not tell where anything was or where to confirm.
A stage approved by the session under the author's approval setting had no control for her to confirm it, and the only answer button left in the chat belonged to an earlier proposal of the same stage that nothing had withdrawn (`ts/proto/web/screens/planpage/WaitGo.tsx`).
Each stage already has a page and a chat of its own (d-k8send), so the plan's page no longer needs to hold their content.
Recorded under the coordinator's role with the author's words, for the author to confirm (d-r709aj).
