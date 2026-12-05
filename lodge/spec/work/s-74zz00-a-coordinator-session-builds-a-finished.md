---
id: s-74zz00
kind: spec
title: "A coordinator session builds a finished plan in a chat of its own"
---

A finished plan is built in a chat of its own, with a coordinator session.
The coordinator starts a build session for each task of the plan and answers the build sessions' questions, and asks the author what it cannot answer.
The author talks to the coordinator in that chat.
The author can let a build run without her: the coordinator then settles what it would ask her, records each such answer as its own decision for her to confirm later, and does not wait for her.
