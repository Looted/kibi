---
"@getkibi/cli": minor
---

<!-- release: new -->

**See whether an edited test still passes the old checks.** `kibi proof replay-base --base <ref>` finds each test that verifies a current firm requirement and was edited in the same change as the code its receipts cover, runs that test as it was at the base revision against the new code, and gives each result a verdict. It is report only: the exit code does not depend on the results and no receipt or status changes.

The command resolves `<base>..<head>` (head defaults to `HEAD`), reads the head knowledge from Git, and replays each test through its `command` proof integration in a temporary worktree of head, with the workspace's installed dependencies and build output linked in. `--json` emits `kibi.proof-replay-base.v2`, `--dry-run` lists the tests it would replay, `--test` narrows the replay and `--timeout` bounds each run, and `--staged` judges the staged change against `HEAD`.

A failing old test is `expected_change` when the range adds, rewords, supersedes or closes the requirement it verifies, `possible_weakening` when the requirement was left alone and the edited test has strictly fewer or looser checks (fewer assertions or cases, more skip/only/todo markers, trivially true assertions, a widened bound), and `behaviour_changed` when the test was only rewritten. A failure that names the environment (a timeout, a missing artefact, a failed build) or that the edited test also shows in the same replay tree is `not_runnable`, not a failure. A failing replay is retried once, and the test's proof step file is restored from the base with it. Check comparison covers JavaScript and TypeScript, Python and a generic fallback.
