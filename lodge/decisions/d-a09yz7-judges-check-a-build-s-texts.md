---
id: d-a09yz7
kind: decision
title: "Judges check a build's texts beside the builder, and a step is accepted once they have answered"
scope: product
decided_by: coordinator
date: 2026-12-05T17:57:16+01:00
quote: {text: "The planning is already quite tight knit in places. So in places where it isn't or specifics, like \"text\" (documentation, outward facing strings, etc.) which as we know benefits from rule judging it might make most sense to have a checker/judge in the loop? But not with the dev session waiting for it but them working in parallel.", where: "Claude Code session on the lodge prototype, on what a build step looks like; then \"A: acceptance waits\" at 17:57", when: "2026-12-05 17:54"}
---

While a step is built, lodge starts a judge in the background at each checkpoint of the builder for the changed files that a rulebook of the project covers, such as strings a person sees, documentation, and instruction texts; the builder does not wait, the judge's findings reach it in the answer of its next checkpoint, to be answered once, and the step is accepted only once every judge has answered and the builder has answered each finding.

## Reasoning

Planning already checks each turn of its talks, while a build checks only by program, at the builder's checkpoints (`ts/proto/BUILD-SESSION.md`), and no model reads what it writes.
Text is where rule judging has paid off in this project: the judges of the prototype's page strings and instruction texts found problems that tests cannot see.
Running the judge beside the builder keeps the builder from waiting, and holding the acceptance keeps a text from shipping unjudged; the cost is at most one judge run before acceptance, not yet measured.
Recorded under the coordinator's role with the author's words, for the author to confirm (d-r709aj).
