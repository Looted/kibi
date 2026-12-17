---
"kibi-antigravity": patch
---

<!-- release: fix -->

**Antigravity lists no Kibi tools in a project that does not use Kibi.** When the client sends its workspace roots and none of them holds a Kibi project, the launcher serves an empty tool list again, as in 2026.12.1, instead of the full catalog. The workspace-less server (every tool, each call naming its `workspaceRoot`) starts only when the client sends no roots or its roots list is empty.

Technical summary: the `roots/list` answer in `bin/mcp-launcher.cjs` goes silent for a non-empty list with no Kibi workspace; a call that carries a Kibi `workspaceRoot` still attaches.
