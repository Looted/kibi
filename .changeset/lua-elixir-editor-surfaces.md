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

**Lua and Elixir files in agent hooks and VS Code.** The agent hooks treat `.lua`, `.ex` and `.exs` files as source code, and the VS Code extension offers its CodeLens, hovers and code actions on them.

Technical summary: the missing extensions join the source extensions of `@getkibi/agent-core` and the two language ids join the extension's; the hook bundles are rebuilt.
