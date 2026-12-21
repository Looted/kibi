---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**Harden staged firm-edit gate, Yarn 1 merge driver, and engine shutdown.** Fixes several edge cases in the staged firm-edit gate, merge-driver resolution, and engine shutdown. The firm-edit gate now catches boundary-straddling deletions (such as deleting a paired type with an adjacent line or a leading JSDoc/decorator on a single-line declaration) and avoids invalidating reviews when an unrelated function sits between a value and type of the same name. Repositories using Yarn 1 at the root now configure `yarn exec -- kibi` for the Git merge driver, member-folder merge drivers are POSIX single-quoted with Windows `.cmd`/`.exe` support, and `kibi engine stop` re-probes sockets before unlinking them after a failed stop request so a live peer is never falsely reported as stopped.

Technical summary:
- `packages/cli/src/public/impact/firm-edit-staged.ts`, `firm-edit-code.ts`, `firm-edit-gate.ts`: switch top/tail deletion matching to interval overlap, emit synthetic hunks for single-line top deletions, and preserve disjoint spans for non-adjacent value+type pairs.
- `packages/cli/src/utils/merge-driver-setup.ts`: use `yarn exec -- kibi` for Yarn lockfiles, POSIX single-quote member driver paths, and support `.cmd`/`.exe` shims on Windows.
- `packages/cli/src/engine.ts`: re-probe `socketPath` with `probeEngineSocket` before unlinking after a `requestError` in `shutdownConnectedDaemon`.

<!-- differential: upgrade-merge-driver-member-folder -->
