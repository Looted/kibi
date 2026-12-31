---
"@getkibi/agent-core": patch
"@getkibi/pi": patch
"@getkibi/dsh": patch
---

<!-- release: fix -->

**The Pi and DeepSeek Harness plugins start the Kibi server in a linked Git worktree.** A worktree without its own `node_modules` uses the installation in the main checkout. <!-- test: packages/agent-core/tests/mcp-launch-plan.end-to-end.test.ts::runs the main checkout's installation from a linked worktree of it -->
