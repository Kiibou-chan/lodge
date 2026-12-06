---
id: d-y1dyk5
kind: decision
title: "lodge runs on Bun 1.4.5"
scope: process
decided_by: author
date: 2026-12-06T13:31:33+01:00
changes:
  - {entry: s-v1sb0j, action: edit}
quote: {text: "Newest version and either change the tests or underlying code to fix the problem.", where: "lodge prototype session, chat", when: "2026-12-06T13:28:20+01:00"}
numbers:
  - {value: "1.4.5", handle: "ts/package.json, packageManager"}
---

lodge runs on Bun 1.4.5, the newest installed version, and the code and tests are changed where it fails them.

## Reasoning

Under 1.4.5 two tests failed that pass under 1.3.14 or fail only on time.
The runner kept a session's token reachable after the session started: the promise chain of starts keeps a callback after it ran, and 1.4.5 keeps a finished async frame as a root, so both held the start frame; the runner now hands the frame over through a holder that is emptied once the session is launched, and the test passes under both versions.
The test that 1001 sign-in options keep the newest 1000 challenges needs about 6 seconds on this machine, past the default of 5, and gets 30, since it checks which challenges are kept and not how fast.
It updates the version that d-xph4ac recorded.
