# kibi-lang-prolog

## 1.2.0

### Minor Changes

- All Kibi npm packages now publish under the `@getkibi/*` scope (`@getkibi/cli`, `@getkibi/mcp`, `@getkibi/core`, `@getkibi/swipl`, plugins, language packs, and host packages). Existing installs using the legacy unscoped `kibi-*` names automatically receive transitional forwarding shims pointing to the matching `@getkibi/*` versions, along with npm deprecation notices and a stderr migration prompt on CLI/MCP invocations.

  - Renamed all 32 publishable npm packages from `kibi-<name>` to `@getkibi/<name>` while keeping CLI binary names (`kibi`, `kibi-mcp`) and MCP Registry server identity (`io.github.Looted/kibi-mcp`) unchanged.
  - Added `scripts/build-legacy-shims.ts` and publish workflow automation to pack, publish, and deprecate transitional forwarding shims for all 31 previously published unscoped packages after `@getkibi/*` promotion.
  - Updated `@getkibi/cli`, `@getkibi/swipl`, `@getkibi/runtime`, `@getkibi/cursor`, plugin catalogs/SBOMs, README, and docs-site to use `@getkibi/*`.

### Patch Changes

- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.

## 1.1.0

### Minor Changes

- c013208: `kibi-lang-prolog` ships the `tree-sitter-swi-prolog` 0.1.3 grammar (was 0.1.0), and the plugin's catalog pins it. A parse error from an unknown prefix or postfix operator in a `.pl` or `.plt` file now stays inside its clause, so the predicates after it are still found. Versioning packages now also moves each language pack's `packVersion` pin in the plugin catalog.

## 1.0.0

### Major Changes

- First release. The SWI-Prolog grammar moved here from `kibi-plugin-treesitter` 2.x so a project installs only the languages it uses.
