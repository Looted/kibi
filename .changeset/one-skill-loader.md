---
"@getkibi/runtime": patch
---

<!-- release: fix -->
**Skills load the same way through MCP and the CLI.** The runtime now reads bundled skills with the same loader as `@getkibi/cli`, so a skill that keeps its Kibi fields under `metadata:` loads the same way through MCP as through the CLI.
