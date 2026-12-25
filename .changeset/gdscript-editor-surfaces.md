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

**GDScript files in agent hooks and VS Code.** The agent hooks treat a `.gd` file as source code, so editing one gets the requirement notes, and the VS Code extension offers its CodeLens, hovers and code actions on GDScript files.

Technical summary: `.gd` joins the source extensions of `@getkibi/agent-core` and `gdscript` joins the extension's language ids; the hook bundles are rebuilt.
