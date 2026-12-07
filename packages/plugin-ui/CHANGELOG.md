# kibi-plugin-ui

## 1.0.0

### Minor Changes

- All Kibi npm packages now publish under the `@getkibi/*` scope (`@getkibi/cli`, `@getkibi/mcp`, `@getkibi/core`, `@getkibi/swipl`, plugins, language packs, and host packages). Existing installs using the legacy unscoped `kibi-*` names automatically receive transitional forwarding shims pointing to the matching `@getkibi/*` versions, along with npm deprecation notices and a stderr migration prompt on CLI/MCP invocations.

  - Renamed all 32 publishable npm packages from `kibi-<name>` to `@getkibi/<name>` while keeping CLI binary names (`kibi`, `kibi-mcp`) and MCP Registry server identity (`io.github.Looted/kibi-mcp`) unchanged.
  - Added `scripts/build-legacy-shims.ts` and publish workflow automation to pack, publish, and deprecate transitional forwarding shims for all 31 previously published unscoped packages after `@getkibi/*` promotion.
  - Updated `@getkibi/cli`, `@getkibi/swipl`, `@getkibi/runtime`, `@getkibi/cursor`, plugin catalogs/SBOMs, README, and docs-site to use `@getkibi/*`.

- 8f66efc: Kibi's plugin packages now declare `kibi-plugin-sdk` consistently as a peer dependency rather than a nested runtime dependency, preventing an older `kibi-cli` install from silently pulling a newer plugin version compiled against a newer `0.x` plugin SDK. `kibi-runtime` now declares `kibi-plugin-sdk` directly so consumers installing `kibi-mcp` or `kibi-runtime` always satisfy the peer requirement cleanly.

  Technical summary:

  - Moved `kibi-plugin-sdk` from `dependencies` to `peerDependencies` (and `devDependencies`) in `kibi-plugin-builtin`, `kibi-plugin-jev`, and `kibi-plugin-ui`, matching `kibi-plugin-search-hints` and `kibi-plugin-treesitter`.
  - Added `kibi-plugin-sdk` to `kibi-runtime` `dependencies` to satisfy `kibi-plugin-builtin` and `kibi-plugin-search-hints` peer requirements.
  - Hardened the npm publish workflow (`publish.yml`, `scripts/release-state.ts`, `scripts/run-release-state.ts`) to stage all tarballs under `--tag staging` with brand-new packages uploaded first, and promote `latest` in dependency order only after all uploads succeed (plus `workflow_dispatch` for clean partial reruns on `master`).

### Patch Changes

- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.
- Updated dependencies [9b05bd9]
- Updated dependencies [3754059]
- Updated dependencies
  - @getkibi/plugin-sdk@0.10.0

## 0.1.5

### Patch Changes

- Updated dependencies [4cddea5]
  - kibi-plugin-sdk@0.9.0

## 0.1.4

### Patch Changes

- Updated dependencies [69b636f]
  - kibi-plugin-sdk@0.8.0

## 0.1.3

### Patch Changes

- 8b37f2d: Remove the `// implements REQ-...` comments from the plugin sources. Kibi no longer reads them; behavior is unchanged.
- Updated dependencies [0087d57]
  - kibi-plugin-sdk@0.7.2

## 0.1.2

### Patch Changes

- Updated dependencies [1ab386d]
  - kibi-plugin-sdk@0.7.0

## 0.1.1

### Patch Changes

- Updated dependencies [f53950a]
  - kibi-plugin-sdk@0.6.0

## 0.1.0

### Minor Changes

- ee91b85: Projects with a UI can opt into the experimental `kibi-plugin-ui`, which keeps agents on the agreed design: `kb_check` then requires every React or Angular component to implement a design requirement and blocks a component that loses the class names or test ids marking its agreed pattern, such as a timeline rewritten as cards. `/kibi-bootstrap` offers the plugin when it finds component files, and a declined offer is remembered in `package.json` `kibi.declinedPlugins`. Requirements that only name a UI pattern are now proved by fresh isolated component tests, so pattern rules do not need browser tests. Projects without the plugin see no new blocking findings.

  - Add the `kibi.check-policy.v1` capability to `kibi-plugin-sdk`: a JSON policy with ownership and pattern-marker rules, validated by `validateCheckPolicyDocument`. `kb_check` reads activated policies as data from the package and never imports plugin code; an unreadable policy blocks. The builtin plugin ships an empty policy.
  - Add the canonical `policy-ownership` and `policy-markers` rules (inert without an activated policy) to the rule registry, the `kb_check` schema and the CLI.
  - Add built-in `ui_pattern`, `same_pattern`, `pattern_marker` and `ui_container` predicate schemas with suggestion keywords.
  - Proof ladder: a scenario whose requirements are grounded only in `ui_pattern`, `same_pattern` and `pattern_marker` accepts `unit` and `integration` tests with fresh receipts; each scenario obligation now reports `acceptedScopes`.
  - `kb_plan_bootstrap` returns `pluginOffers` and a `plugin_offer` recommended action; `kibi.declinedPlugins` is validated as a list of bare package names. The `kibi-bootstrap` and `kibi-usage` skills cover the offer and the UI pattern workflow.
  - New package `kibi-plugin-ui` ships the UI design policy. It is optional and not part of the default install.

  Migration: none required. To enable the guard, install `kibi-plugin-ui` as a dev dependency and activate `kibi.check-policy.v1` in `augment` mode under `package.json` `kibi.plugins`; expect `policy-ownership` findings for existing components until they are linked to design requirements or tagged `review:ui-unconstrained`.

### Patch Changes

- Updated dependencies [ee91b85]
  - kibi-plugin-sdk@0.5.0
