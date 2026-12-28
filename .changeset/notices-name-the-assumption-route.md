---
"@getkibi/agent-core": patch
---

<!-- release: fix -->

**The warnings say an open assumption lets the commit through.** The warning about a change of the Kibi level or a lowered required evidence now says the commit is blocked until the change is approved at signoff unless an open assumption records that exact change, and tells the agent to record it with `kibi signoff --assume -` and carry on. The firm-rule warning likewise names the open assumption that covers the requirement and symbol. <!-- test: packages/agent-core/tests/level-guard.test.ts::the agent is told it is the person's decision and the commit gate holds it -->

<!-- differential: gates-delete-leading-decorator -->
<!-- differential: gates-nested-template-literal -->
