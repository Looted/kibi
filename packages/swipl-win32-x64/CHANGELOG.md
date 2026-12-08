# kibi-swipl-win32-x64

## 1.1.1

### Patch Changes

- Windows x64 bundled SWI-Prolog now publishes under `@getkibi/swipl-win32-x64` so npm's unscoped name filter no longer blocks the release. Existing installs pick up the scoped optional dependency automatically when updating `kibi-swipl`.

  - Renamed `kibi-swipl-win32-x64` to `@getkibi/swipl-win32-x64` in the `kibi-swipl` resolver, `optionalDependencies`, package catalog, and release manifest.
  - Updated `kibi-runtime` build externals and `kibi-cursor`'s worktree resolver to recognize `@getkibi/swipl-*`.

## 1.1.0
