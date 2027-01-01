---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/opencode": patch
"@getkibi/pi": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-claude": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: fix -->

**Usage telemetry tells expected answers apart from faults, and names the Kibi build.** Bad input and workspace states are counted as `rejected` instead of `error`, and events carry `build_commit`, the commit of Kibi's own source the package was packed from. <!-- test: packages/cli/tests/usage-telemetry-refusal-routes-e2e.test.ts::an unusable claim key and other expected exits are sent as rejected -->

- More error codes are classified as `rejected`. <!-- test: packages/cli/tests/usage-telemetry-refusal-routes-e2e.test.ts::an unusable claim key and other expected exits are sent as rejected -->
- `kibi hooks guard`, `kibi merge-driver`, `kibi hooks install`, `kibi usage-metrics` and `kibi graph` record an error category on their expected non-zero exits.
- `kibi sync` records why a branch did not resolve (for example `unborn_branch`) instead of `branch_resolution_failed`; its message and exit code stay as they were.
- A subject or property key that normalizes to nothing fails with `VALIDATION_FAILED`, and `kibi branch recover` failures carry a code. <!-- test: packages/cli/tests/usage-telemetry-refusal-routes-e2e.test.ts::an unusable claim key and other expected exits are sent as rejected --> Search and status keep the code or the cause of the error underneath.
- `build_commit` is written into packages when they are packed for release, and is `null` for a build that was not packed. Kibi does not read the workspace's Git for it. <!-- test: packages/cli/tests/usage-telemetry-refusal-routes-e2e.test.ts::an unusable claim key and other expected exits are sent as rejected -->
- When `git --version` fails next to a `.git` entry, the message says why, and for a missing Git suggests reopening the terminal or app to pick up a new `PATH`.
- When Git cannot be run inside a repository, the `GIT_NOT_AVAILABLE` message says why Git is needed there, and that Kibi runs without it only outside a Git repository.
