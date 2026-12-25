---
"@getkibi/agent-core": patch
"kibi-antigravity": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-vibe": patch
"kibi-zcode": patch
"kibi-vscode": patch
---

<!-- release: new -->

**PowerShell and Zig files in agent hooks and VS Code.** The agent hooks treat `.ps1`, `.psm1` and `.zig` files as source code, and the VS Code extension offers its CodeLens, hovers and code actions on them.

Technical summary: the missing extensions join the source extensions of `@getkibi/agent-core` and the two language ids join the extension's; the hook bundles are rebuilt.
