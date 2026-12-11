---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**The firm-requirement edit guard now runs on OpenCode v2.** The v2 plugin entry registered only the session context, `tool.execute.after` and command hooks, so the pre-edit stop for code that implements a firm requirement never fired there. It now bridges `tool.execute.before` to the same handler OpenCode v1 uses, and the hold propagates so the edit is stopped once. The `shell` tool is treated like `bash`, and `read` accepts a `path` argument as well as `filePath`, so shell edits and reads under v2 are guarded and linked too.
