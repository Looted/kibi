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
<!-- release: fix -->
**A squashed or one-commit history no longer marks every rule's code as older than the rule.** A commit with no parent, authored after the requirement was stated, says nothing about which came first.

Search, the edit hooks and `kb_review_firm_edit` leave such code out of the "older than its record" note and conflict path. <!-- test: packages/cli/tests/consumer/assumption-rollback-flow.test.ts::says nothing about code being older than a rule stated before it -->
For a rule no commit holds yet, the edit hook now says that writing what it asks is the change's work, not a contradiction. <!-- test: packages/cli/tests/consumer/assumption-rollback-flow.test.ts::the edit hook says writing it is the work, not a contradiction -->
