---
"@getkibi/opencode": patch
---

<!-- release: fix -->

**Installing the OpenCode plugin with pnpm or Yarn no longer warns about missing peer dependencies.** `@opentui/core` is now an optional peer dependency of `@getkibi/opencode` instead of an optional dependency, so no package manager installs it or reports the peers it wants (`web-tree-sitter`, `typescript`).

Technical summary: only `dist/tui.js` imports `@opentui/core`, inside OpenCode, which provides it; the server entry never does. npm, pnpm, Yarn 1 and Bun installs of every packed package print no peer, deprecated or engine warning.
