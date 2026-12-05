---
id: d-rm9qvw
kind: decision
title: "The shape's map shows folders first"
scope: product
decided_by: coordinator
date: 2026-12-05T18:32:28+01:00
quote: {text: "A: folders first", where: "Claude Code session on the lodge prototype, answering what the map of the shape of the code should become, after a mock", when: "2026-12-05 18:32"}
---

The map of a shape of the code shows one card per folder, with its files and how many names they hold, in rows from the entry points to what everything uses, and one line between two folders whose width and label give how many lines between names it stands for.
Opening a folder shows its files in rows from user to used, with the lines between them; a folder nothing uses stands aside, marked so.

## Reasoning

The map drew every file as a box and every line between names, so a shape of about two dozen files showed close to a hundred lines, most running side by side where none could be followed (`ts/proto/shared/shapeMap.ts`).
Lines between folders bring that down to about ten and show how the code hangs together on one screen, and the lines between files show only for the folder a person opens.
Recorded under the coordinator's role with the author's words, for the author to confirm (d-r709aj).
