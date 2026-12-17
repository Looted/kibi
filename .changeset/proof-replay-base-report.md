---
"@getkibi/cli": minor
---

<!-- release: new -->

**See whether an edited test still passes the old checks.** `kibi proof replay-base --base <ref>` finds each test that verifies a current firm requirement and was edited in the same change as the code its receipts cover, runs that test as it was at the base revision against the new code, and reports `passes`, `fails`, `not_runnable` or `skipped`. It is report only: the exit code does not depend on the results and no receipt or status changes.

The command resolves `<base>..<head>` (head defaults to `HEAD`), reads the head knowledge from Git, and replays each test through its `command` proof integration in a temporary worktree of head, with the workspace's installed dependencies and build output linked in. `--json` emits `kibi.proof-replay-base.v1`, `--dry-run` lists the tests it would replay, `--test` narrows the replay and `--timeout` bounds each run.

A test edited together with a requirement the same range adds or rewords is flagged as expected to differ, so a deliberate change of behaviour is not mistaken for a weakened test.
