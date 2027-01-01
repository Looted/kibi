---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
"@getkibi/openclaw": patch
"@getkibi/pi": patch
"@getkibi/dsh": patch
---
<!-- release: behaviour -->
**A rule you have just stated is no longer recorded as contradicted by the code that has not been written yet.** Kibi tells the agent to make the change and record `keeps`.

`kb_review_firm_edit` refuses a `contradicted` verdict on a requirement the person stated that no commit holds yet. <!-- test: packages/cli/tests/consumer/assumption-rollback-flow.test.ts::takes no contradicted verdict until a commit holds it -->
