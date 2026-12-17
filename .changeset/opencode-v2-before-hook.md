---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**The `shell` tool is guarded like `bash` in OpenCode.** The plugin's firm-requirement edit stop treats the `shell` tool like `bash`, so shell edits are held once, and `read` accepts a `path` argument as well as `filePath`. The v2 entry carries a `tool.execute.before` bridge for hosts whose v2 context offers a tool domain; OpenCode's published v2 plugin API (1.19.6) has none, so the stop runs through the v1 entry (see the `opencode-v2-published-api` changeset).
