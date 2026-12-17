---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**On OpenCode 2.x a `write` that creates a file is now treated as a new file.** It was reported as an edit, so the new-file advisory and the file-creation lifecycle rule never applied there.

Technical summary: OpenCode 2's `write` result is `{ output: "Created file successfully: …" }`, so the v1 `existed` flag was never present. The `execute.before` bridge (now registered whenever the plugin has an `event` hook) records whether the target file exists just before each `write` (`createWriteTracker`), and `legacyEventsFromToolExecution` emits `file.created` from that check; without it, the `existed` flag and then a `Created file` output line are used.
