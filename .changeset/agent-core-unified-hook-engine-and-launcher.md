---
"@getkibi/agent-core": minor
---

<!-- release: internal -->

**A shared hook engine and MCP launch plan for host adapters.** `@getkibi/agent-core` adds one lifecycle engine that only advises, a private per-user session store and a launch plan for the project's own Kibi MCP server; the Pi package is the first host adapter built on them, and there is nothing to do.

- `createHookEngine` counts edits made through edit tools and in-place shell commands, warns about direct `.kb/` writes, and reminds once about each changed source file no later impact check covered. It never blocks, denies or asks. <!-- test: packages/agent-core/tests/hook-engine-and-state-store.test.ts::warns about a direct .kb write and never blocks it -->
- Session state lives under a per-user temporary directory with owner-only permissions, and a failure to read or write it becomes a warning. <!-- test: packages/agent-core/tests/hook-engine-and-state-store.test.ts::warns and lets the call go on when its state cannot be stored -->
- `resolveMcpLaunchPlan` runs the installed package's declared bin with Node, and plans nothing in a workspace without `.kb/manifest.json`. <!-- test: packages/agent-core/tests/mcp-launch-plan.test.ts::plans nothing for a workspace that has not adopted Kibi -->
- `isOwnedByWorkspace` excludes files of nested checkouts and resolves symlinks. <!-- test: packages/agent-core/tests/hook-engine-and-state-store.test.ts::excludes nested checkouts, other trees and the root itself -->
