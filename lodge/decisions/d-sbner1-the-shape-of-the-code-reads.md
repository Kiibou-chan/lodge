---
id: d-sbner1
kind: decision
title: "The shape of the code reads as code, with signatures stored neutrally for shared names"
scope: product
decided_by: coordinator
date: 2026-12-05T15:00:09+01:00
changes:
  - {entry: s-5g5ak3, action: create}
quote: {text: "could it make sense to display this in a more code like manner? with “files” in tabs and functions and datastructures as stubs with comments on them as “documentation”?", where: "Claude Code session on the lodge prototype, after a review of the shape of the code page", when: "2026-12-05 14:56"}
---

The shape of the code is shown as files with stubs and doc comments; names another step or part uses get a signature, stored in a neutral form with per-project projection rules and a written signature where the neutral form falls short.

## Reasoning

The author asked for a code-like view, and then chose, at 14:58, signatures only for names another step or another part uses (SHAPECODE-2 A), and asked whether they "should be saved in a “neutral” description that can simply be projected in whatever form is wanted?"; at 14:59 she chose the neutral core with per-project projection rules and a written signature as the escape (SHAPECODE-3 A).
Names used across steps are fixed once a second step builds against them, so writing their signatures at planning costs nothing extra; internal names stay the builder's.
A neutral core alone cannot say how a language expresses failure or values that arrive later, so each project sets how it writes those, and the session writes a signature in the project's language where the core cannot say it.
Today the shape records takes and returns as data types without parameter names, and field types as plain words (`ts/proto/server/chats/shapeTools.ts:24-52`).
Recorded under the coordinator's role with the author's words, for the author to confirm (d-r709aj).
