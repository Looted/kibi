# kibi-swipl-linux-arm64-gnu

## 1.2.0

### Minor Changes

- All Kibi npm packages now publish under the `@getkibi/*` scope (`@getkibi/cli`, `@getkibi/mcp`, `@getkibi/core`, `@getkibi/swipl`, plugins, language packs, and host packages). Existing installs using the legacy unscoped `kibi-*` names automatically receive transitional forwarding shims pointing to the matching `@getkibi/*` versions, along with npm deprecation notices and a stderr migration prompt on CLI/MCP invocations.

  - Renamed all 32 publishable npm packages from `kibi-<name>` to `@getkibi/<name>` while keeping CLI binary names (`kibi`, `kibi-mcp`) and MCP Registry server identity (`io.github.Looted/kibi-mcp`) unchanged.
  - Added `scripts/build-legacy-shims.ts` and publish workflow automation to pack, publish, and deprecate transitional forwarding shims for all 31 previously published unscoped packages after `@getkibi/*` promotion.
  - Updated `@getkibi/cli`, `@getkibi/swipl`, `@getkibi/runtime`, `@getkibi/cursor`, plugin catalogs/SBOMs, README, and docs-site to use `@getkibi/*`.

### Patch Changes

- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.

## 1.1.0

## 1.0.2

## 1.0.1

### Patch Changes

- 2a2b2db: Every Kibi package page on npm now has a README that says what the package is for and how to install it, and links to the documentation site. Package metadata now points npm's "Homepage" link at the documentation site, its "Repository" link at the package's own folder on GitHub, and adds an "Issues" link.

  Adds READMEs to `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, `kibi-codex`, `kibi-plugin-builtin` and `kibi-plugin-sdk`. Sets `homepage` to https://looted.github.io/kibi/, adds `repository.directory` and `bugs` to every package, and refreshes the `kibi-plugin-treesitter` integrity manifest and source-analyzer approval for its changed `package.json`.

## 1.0.0

### Major Changes

- Initial release: the relocatable SWI-Prolog 10.0.2 runtime for linux-arm64-gnu. The package family versions together and is released from the pinned swipl-build pipeline archives.
