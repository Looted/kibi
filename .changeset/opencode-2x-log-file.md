---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**On OpenCode 2.x Kibi's failure messages can be found.** OpenCode 2 shows a plugin's stderr only with `--print-logs`, not in `opencode.log` or the terminal UI, so a skill, command or hook that failed to register was invisible. Kibi now also appends those messages, and the notice about what OpenCode 2 does not offer, to `kibi-opencode-<uid>/kibi-opencode.log` under the system temp directory, and the notice names the path.

Technical summary: `logger.ts` gains `operationalLogFile()` and `setLogFile()`; `error()` (the operational channel) appends a timestamped line when a file is set, and the log restarts once it passes 256 KiB. The v2 `setup` sets the file when the v1 entry is not also loaded. Advisory logging is unchanged. OpenCode 2's plugin context offers no log domain (`app` has only `name`, `version` and `channel`), so there is no host log to use.
