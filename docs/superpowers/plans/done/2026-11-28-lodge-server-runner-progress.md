# Progress: docs/superpowers/plans/done/2026-11-28-lodge-server-runner.md

Branch `server-runner`; the plan of the server's build step 4 (the runner, starting local sessions, then cloud sessions).
Reports and reviews: `docs/superpowers/plans/done/2026-11-28-lodge-server-runner/`, one `<slice>-report.md` and `<slice>-review.md` per slice, the merge reports, the real-binary probes, the two whole-branch reviews, and the two fix reports.

Plan: 588e3a6 on `server-plans`, with its reviews `plan-review-spec.md` and `plan-review-build.md` and the rechecks `plan-recheck.md` and `plan-recheck2.md`; 919bf4f (result types take the kind form; the preflight checks step 2's `mayStart`).
Waves 0 and 1: the runner package and its rules in 6c5ca04, slice P (protocol, modes, timers, proofs) in 8a11279, slice M (machines) in be9fee5, their fix round in b6f94da (`w01-report.md`, `w01-review.md`); step 2 merged under them in 86227aa.
Wave 2: slice G (placements, `startRules`, the limits per chain) merged in 3dc4ba4, S (start items in the waiting list) in 0d8fb78, R (runner config and registration) in 612fb1b, L (spawning and the local Claude Code agent) in 4b52843 (`merge-w2-report.md`).
Wave 3: H1 (dispatch) in e6ff150, H2 (the runner hub and its socket) in 5b5e5cd, D (the daemon) in 23f7501, X (the Codex agent) in 51ae3cf, with the joins from bea25cd to c608c01 (`merge-w3-report.md`).
K3 and K4, the real binaries: merged as slice K in 63374ac (`realbin-probes.md`, `k-report.md`, `k-review.md`).
Wave 4: slice O (wiring, person operations, the page's session forms) in 897f90d (`merge-w4-report.md`).
Wave 5: W (`lodge runner serve`) in d680d2f, T (the relay and the reply form) in 8d9df99, the server's stop in dd17a86 (`merge-w5-report.md`, `stop-report.md`).
Wave 6: C2 (cloud identity and reports) in 7dcfaba, C1 (cloud start and follow-up) in fd55f31, with one reply bound in f60a441 and the stop and cloud end-to-end tests in 085104b (`merge-w6-report.md`).
Final round: from `final-server-review.md` (I-1, I-2) and `final-runner-review.md` (I1), the fixes merged in f86f3fe (`fs-report.md`) and 7f1613e (`fr-report.md`); the join test in 85b1a16; the cloud forms as Claude Code 2.1.332 shows them in 2212590.
Open for the author: the calls of section 4 awaiting her confirmation, the handshake secret in the event log (M-3 of `final-server-review.md`), and what section 12 of the plan lists as unverified.
