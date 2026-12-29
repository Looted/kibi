---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/core": minor
"kibi-claude": minor
"@getkibi/codex": minor
"@getkibi/cursor": minor
"kibi-zcode": minor
"kibi-antigravity": minor
"kibi-vibe": minor
"@getkibi/opencode": minor
"@getkibi/openclaw": minor
"@getkibi/pi": minor
"@getkibi/dsh": minor
---
<!-- release: behaviour -->
**The other decisions only you make no longer stop the work either: the agent records an assumption and you decide before the pull request.** This covers an edit that makes part of a firm requirement false, a moved Kibi level, a lowered `required_evidence` and a firm requirement the agent would supersede.

A `changes` review with `conflictQuestion` also records an assumption, and `kibi signoff --assume -` records the level, evidence and supersede kinds. <!-- test: packages/cli/tests/commands/signoff.test.ts::writes one open assumption per choice, which signoff lists -->
The commit check warns instead of blocking a change that carries the matching open assumption, and blocks it otherwise. <!-- test: packages/cli/tests/public/impact/decision-gate.test.ts::an open assumption for the exact change makes the finding a warning -->
An implemented requirement nobody approved is now reported at commit without blocking it, and `kibi signoff` lists it. <!-- test: packages/cli/tests/commands/signoff.test.ts::are listed with the code that implements them -->
An assumption approves nothing and changes no requirement. <!-- test: packages/agent-core/tests/assumption-kinds.test.ts::a lowered floor waits until the floor is as high again -->
The hooks and skills now tell the agent to carry on with its recommendation and put each question to you at the end. <!-- test: packages/agent-core/tests/session-brief.test.ts::names the three steps of a change, when to take them, and the conflict rule -->
