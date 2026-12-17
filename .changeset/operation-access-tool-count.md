---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: fix -->

**The operation-access skill states the real MCP tool count.** The bundled `kibi-usage` reference said the MCP catalog has 18 tools; it has 20, and eight under the `core` profile. The skill's numbers and the `core` tool list now come from the tool registry when the skill is generated, so they cannot drift again.

Technical summary: `scripts/generate-operation-access.ts` reads `MCP_TOOL_ORDER` and `DEFAULT_PROFILE_TOOLS` (now exported from `mcp/src/tools-config.ts`) instead of fixed text; the canonical skill and every mirror are regenerated.
