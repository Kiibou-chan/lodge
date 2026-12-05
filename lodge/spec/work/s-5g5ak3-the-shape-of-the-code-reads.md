---
id: s-5g5ak3
kind: spec
title: "The shape of the code reads as code, with neutral signatures for shared names"
---

The shape of the code shows each file with its functions and data structures as stubs, their descriptions as doc comments, and the step and contract lines each serves.
A name that another step or another part uses has a signature: named parameters and a result, with types as structured terms (such as list of, map of, or none, id of), and whether it can fail or arrives later.
Each project sets how its language writes failure and values that arrive later, and the signature is projected into that language, or into plain words.
Where the neutral form cannot say what the language needs, the session also writes the signature in the project's language, and that text is shown as written.
Names used only inside one step keep a name and a description.
