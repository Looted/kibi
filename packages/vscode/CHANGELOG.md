# kibi-vscode

## 1.2.1

### Patch Changes

- 3754059: npm package pages now say what each package does and who it is for. `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, the Codex, Cursor and OpenCode plugins, `kibi-plugin-sdk` and `kibi-plugin-builtin` have descriptions that name Kibi as the requirements framework for AI coding agents and gain npm `keywords` (requirements, requirements traceability, AI coding agents, MCP and the agent hosts they serve); the VS Code extension gains the same search keywords. The MCP registry entry for `kibi-mcp` now opens with the same definition.
- 5a784c4: Kibi now describes itself everywhere the way the landing page does: a requirements framework for AI coding agents. The documentation's opening page, the README and package READMEs, the npm package descriptions, the MCP server description, and the Codex, Antigravity, Cursor and Mistral Vibe plugin listings no longer call it an "agent-native requirements compiler" or a "queryable knowledge base".
- Updated dependencies [88931a5]
- Updated dependencies [70110e0]
- Updated dependencies [9b05bd9]
- Updated dependencies [e108b93]
- Updated dependencies [664c28b]
- Updated dependencies [1abb284]
- Updated dependencies [ae0494f]
- Updated dependencies [3754059]
- Updated dependencies [5a784c4]
- Updated dependencies
- Updated dependencies [41583d4]
  - @getkibi/cli@2.47.0

## 1.2.0

### Minor Changes

- e477332: Kibi's harness plugins now display the Kibi icon consistently across Claude Code, Cursor, Codex, and light- or dark-theme MCP clients. The Claude Code npm package now includes its bundled slash commands (`commands/kibi-signoff.md`), the Codex plugin adds `interface` metadata and starter prompts in `.codex-plugin/plugin.json`, and the VS Code extension now registers the Kibi MCP server through VS Code's `mcpServerDefinitionProviders` API instead of an unsupported static `contributes.mcp` block.

  Technical summary:

  - `kibi-claude`: bundled `assets/logo.png`, added `icon` and `displayName` to `.claude-plugin/plugin.json` (removing the unsupported `icon` field from the `kibi-claude` entry in `.claude-plugin/marketplace.json`), and added `assets` and `commands` to `package.json` `files`.
  - `kibi-codex`: kept `.codex-plugin/plugin.json` (so Codex continues loading `.mcp.json` and `hooks/hooks.json`), bundled `assets/logo.png` and `assets/composer-icon.svg`, and added `interface` presentation metadata (`displayName`, `shortDescription`, `defaultPrompt`, `brandColor`).
  - `kibi-cursor`: bundled `assets/logo.svg`, declared `logo` in `.cursor-plugin/plugin.json`, included `assets` and `LICENSE` in package outputs, and synced `plugins/kibi-cursor`.
  - `kibi-mcp`: removed `theme: "dark"` from `KIBI_ICONS` so MCP clients render the icon on both light and dark backgrounds.
  - `kibi-vscode`: replaced the non-functional static `contributes.mcp.servers` block with `contributes.mcpServerDefinitionProviders` and `vscode.lm.registerMcpServerDefinitionProvider` (workspace-gated on `.kb/manifest.json`, passing `KIBI_MCP_ATTACH_ROOT`, resolving `kibi.mcp.serverPath` → project-local `node_modules/.bin/kibi-mcp` → PATH, and degrading gracefully on older VS Code hosts).
  - `kibi-zcode`, `kibi-vibe`, `kibi-opencode`: added `LICENSE` to package payloads, standardized marketplace `homepage` URLs to `https://looted.github.io/kibi/`, removed the stray nested `packages/opencode/.changeset/` file, and added an icon drift test (`scripts/tests/plugin-icons-drift.test.ts`).

### Patch Changes

- Updated dependencies [71f0537]
- Updated dependencies [6b4bb5d]
- Updated dependencies [708d968]
- Updated dependencies [15b57e2]
- Updated dependencies [b8a5010]
- Updated dependencies [2f7b4f0]
- Updated dependencies [0e252d4]
- Updated dependencies [370e376]
- Updated dependencies [d56ac3f]
- Updated dependencies [3ea1727]
- Updated dependencies [532e8ff]
- Updated dependencies [1a01cfe]
- Updated dependencies [8cb077c]
- Updated dependencies [6cdc2ee]
- Updated dependencies [da54a73]
- Updated dependencies [c1fe951]
- Updated dependencies [164c751]
- Updated dependencies [25ce1ab]
- Updated dependencies [22a9a39]
- Updated dependencies [15c0170]
- Updated dependencies [bf18c03]
- Updated dependencies [f7f0209]
- Updated dependencies [df6dbfd]
- Updated dependencies [17bb194]
- Updated dependencies [0851175]
- Updated dependencies [79f5a84]
- Updated dependencies [4cddea5]
- Updated dependencies [a4019b7]
- Updated dependencies [7bacaad]
- Updated dependencies [c1fe951]
- Updated dependencies [5892438]
- Updated dependencies [b011b59]
  - kibi-cli@2.46.0

## 1.1.1

### Patch Changes

- b6ac04c: CodeLens titles now label a single uncategorized linked entity as "1 other" instead of "1 othe". The Knowledge Base tree no longer misreads an entity whose type matches a built-in object property name (such as `constructor`) as having a documentation folder.
- Updated dependencies [fccc13a]
- Updated dependencies [282f7ba]
- Updated dependencies [46ecef0]
- Updated dependencies [7a4b299]
- Updated dependencies [82232ab]
- Updated dependencies [d7698a2]
- Updated dependencies [8b88fec]
- Updated dependencies [38ffe61]
- Updated dependencies [a994bd3]
- Updated dependencies [d96582d]
- Updated dependencies [0962e49]
- Updated dependencies [a8508a1]
- Updated dependencies [7268060]
- Updated dependencies [43cf20f]
- Updated dependencies [dd11641]
- Updated dependencies [2924762]
- Updated dependencies [2db1175]
- Updated dependencies [b08edea]
- Updated dependencies [8c94528]
- Updated dependencies [029f99b]
- Updated dependencies [03d2308]
  - kibi-cli@2.42.0

## 1.1.0

### Minor Changes

- 7a3edce: Signoff is now one readable view instead of loose chat text. `kibi signoff` lists the requirements a change adds, rewrites, retires or affects, each quoted with its firmness, origin, scenarios and proof state, and `kibi signoff --questions` numbers the decisions waiting for you next to the recorded rule each one would change or conflict with. The output is a fenced Markdown block for the agent's reply, a self-contained HTML page (`--format html --open`) or JSON, and every run keeps the latest view in `.kb/briefs/signoff/`.

  Claude Code renders the block as Markdown through a new `MessageDisplay` hook (`KIBI_SIGNOFF_DISPLAY=0` turns it off), OpenCode 2 draws it as a framed card with a `/kibi-signoff` command and a toast, and VS Code offers a **Kibi: Show Requirements Signoff** panel that refreshes as the agent updates it. The `kibi-decisions` and `kibi-commit-review` skills now tell agents when to run it.

### Patch Changes

- Updated dependencies [70db58e]
- Updated dependencies [5e3541e]
- Updated dependencies [140a61c]
- Updated dependencies [16ed600]
- Updated dependencies [7a3edce]
- Updated dependencies [180196c]
- Updated dependencies [3b43238]
- Updated dependencies [8493b53]
- Updated dependencies [98254ef]
- Updated dependencies [0a9c431]
- Updated dependencies [06fb484]
- Updated dependencies [3162508]
- Updated dependencies [668c332]
  - kibi-cli@2.30.0

## 1.0.2

### Patch Changes

- This coordinated release includes the OpenCode adapter and VS Code extension after their package manifests were reformatted. Their runtime behavior and package metadata values are unchanged.

  - Publish fresh package versions for the two manifest-only changes alongside the other packages changed since the previous versioning commit.

- Updated dependencies [b375e8f]
- Updated dependencies [783cc75]
- Updated dependencies [58a9181]
- Updated dependencies [783cc75]
- Updated dependencies [e6571b4]
- Updated dependencies [142d7ee]
- Updated dependencies [39a6d3a]
- Updated dependencies [86ec793]
- Updated dependencies [b466319]
- Updated dependencies [5420c44]
- Updated dependencies [783cc75]
- Updated dependencies [217b044]
- Updated dependencies [e6be0cc]
- Updated dependencies [86ec793]
- Updated dependencies [16919be]
- Updated dependencies [8985874]
- Updated dependencies [c77b371]
- Updated dependencies [db07d8f]
- Updated dependencies [7de8890]
- Updated dependencies [f33a665]
- Updated dependencies [5e8c9ef]
- Updated dependencies [e697943]
  - kibi-cli@2.1.0

## 1.0.1

### Patch Changes

- Updated dependencies [4b8594f]
- Updated dependencies [198d083]
- Updated dependencies [e09882a]
- Updated dependencies [d53e77a]
- Updated dependencies [8b49574]
- Updated dependencies [a379c9a]
- Updated dependencies [3de05e9]
- Updated dependencies [7dfd0a5]
- Updated dependencies [0fba134]
- Updated dependencies [d53e77a]
- Updated dependencies [121a83c]
- Updated dependencies [e6cd1f1]
- Updated dependencies [940bda8]
- Updated dependencies [acde181]
- Updated dependencies [ebe2d36]
- Updated dependencies [b1682f1]
- Updated dependencies [63c1fa6]
- Updated dependencies [11ba1ef]
- Updated dependencies [7de82d4]
- Updated dependencies [dd6bab9]
- Updated dependencies [b7d12c2]
- Updated dependencies [ef0462c]
- Updated dependencies [812c201]
- Updated dependencies [f71e7eb]
- Updated dependencies [b1682f1]
- Updated dependencies [a3878e9]
- Updated dependencies [9ea635e]
- Updated dependencies [70b954d]
- Updated dependencies [5999143]
- Updated dependencies [af143b5]
- Updated dependencies [a6dddfc]
- Updated dependencies [b482a40]
- Updated dependencies [87e7613]
- Updated dependencies [964ffee]
- Updated dependencies [c4c3832]
- Updated dependencies [d53e77a]
- Updated dependencies [4153ada]
- Updated dependencies [4a60507]
- Updated dependencies [e499c83]
  - kibi-cli@2.0.0

## 1.0.0

### Major Changes

- 9e6fb3f: Kibi now uses one opinionated project contract: all Kibi-managed knowledge lives under `.kb/`, check enforcement is owned by the installed Kibi version, and projects can no longer weaken health by disabling rules or relocating entity paths in `.kb/config.json`. Existing repositories must run `kibi migrate --yes` to move legacy `documentation/...` knowledge into the canonical layout and adopt `.kb/manifest.json`.

  Advisory modeling checks still run by default, but they report as non-blocking quality diagnostics instead of failing `kibi check`. Migration rewrites the old blanket `.kb/` gitignore stanza so authored lanes are trackable, and a malformed leftover `config.json` blocks the one-way cutover instead of guessing default paths.

  - Remove user-configurable entity paths and persistent `checks.rules` overrides; retire `.kb/config.json` after migration.
  - Introduce `.kb/manifest.json` for Kibi-owned lifecycle metadata (schema version, semantic backfill state).
  - Add one-way legacy storage migration (`documentation/` and custom configured paths → `.kb/<lane>/`).
  - Split check results by enforcement class: canonical → blocking violations; advisory → quality diagnostics; migration → explicit `--rules` only. Default execution is derived from the class (no separate `runsByDefault` flag).
  - Normalize legacy Kibi `.gitignore` fences during init and migrate; treat `.kb/migrations/` as derived runtime state.
  - Fail closed when leftover `.kb/config.json` cannot be parsed.
  - Update init, sync, hooks, staged evidence, doctor, migration-plan, and integration packages for canonical paths.
  - Generate the requirement-health report on pull requests as a `kibi-pr-report` artifact; keep GitHub Pages deployment on the default branch only.
  - OpenCode treats canonical `.kb/` entity lanes as knowledge that requires evidence; only derived runtime trees (and leftover `config.json`) are ignored.
  - Cursor and Codex hook path policy treat canonical `.kb/` lanes as tracked knowledge, not opaque compiled-store paths.
  - Pending relationship shards are not treated as symbols manifests during source discovery.

### Patch Changes

- Updated dependencies [6ca08bb]
- Updated dependencies [a2acea9]
- Updated dependencies [33262f8]
- Updated dependencies [9e6fb3f]
- Updated dependencies [3d7d04f]
- Updated dependencies [2d6cc59]
- Updated dependencies [8f71f1a]
- Updated dependencies [a07fad5]
- Updated dependencies [2e68da9]
- Updated dependencies [4cf383b]
- Updated dependencies [7bc4f61]
- Updated dependencies [15b5825]
- Updated dependencies [51fb55b]
- Updated dependencies [1ca62af]
- Updated dependencies [f1a6d5c]
- Updated dependencies [1ca62af]
- Updated dependencies [44fd818]
- Updated dependencies [8fe890c]
- Updated dependencies
- Updated dependencies [7654339]
- Updated dependencies [c77d3f1]
- Updated dependencies [395e38f]
- Updated dependencies
- Updated dependencies [535dea8]
- Updated dependencies [5fdb828]
- Updated dependencies [b97329a]
- Updated dependencies [4c75e4d]
- Updated dependencies [c942344]
- Updated dependencies [07803e4]
- Updated dependencies [b746960]
- Updated dependencies [400e88c]
  - kibi-cli@1.0.0

## 0.4.14

### Patch Changes

- Updated dependencies
  - kibi-cli@0.21.0

## 0.4.13

### Patch Changes

- Dogfood projects now get branch-local knowledge bases that follow the exact Git ref, actionable stale-source diagnostics, and a sanctioned relationship cleanup path. Verification receipts and packed package provenance are stricter and reproducible, while agents receive conservative symbol-recovery guidance and explicit interim-state signals. This prevents silent `master`/`main` drift and makes passing E2E evidence distinguishable from complete semantic proof.

  - Remove implicit branch-name normalization and add previewed legacy branch migration.
  - Add exact relationship deletion, v2 receipt/schema parity, status diagnostics, dogfood package manifests, and SkillOpt cases.

- Updated dependencies [9d71304]
- Updated dependencies
- Updated dependencies [7ddbaff]
- Updated dependencies [9d71304]
- Updated dependencies
- Updated dependencies [9d71304]
  - kibi-cli@0.20.0

## 0.4.12

### Patch Changes

- Updated dependencies
- Updated dependencies [3ac9a89]
  - kibi-cli@0.19.0

## 0.4.11

### Patch Changes

- Updated dependencies
  - kibi-cli@0.18.0

## 0.4.10

### Patch Changes

- Updated dependencies [5e4e126]
- Updated dependencies [6d66110]
- Updated dependencies [750ff49]
- Updated dependencies [2a85fc8]
- Updated dependencies [a28d325]
- Updated dependencies [38f72bf]
- Updated dependencies [2d93976]
- Updated dependencies [2f9073c]
- Updated dependencies [a52b592]
  - kibi-cli@0.17.0

## 0.4.9

### Patch Changes

- Updated dependencies [80d5173]
- Updated dependencies
- Updated dependencies
- Updated dependencies [b2b1792]
- Updated dependencies [610b5be]
  - kibi-cli@0.16.0

## 0.4.8

### Patch Changes

- Updated dependencies [6abc7ea]
- Updated dependencies [212fe1c]
- Updated dependencies [8c3a2e9]
- Updated dependencies [6c132ee]
- Updated dependencies [cafa25f]
- Updated dependencies [0a8a5d3]
- Updated dependencies [212fe1c]
- Updated dependencies [a0fee4a]
- Updated dependencies [c229a35]
- Updated dependencies [6c132ee]
- Updated dependencies [212fe1c]
- Updated dependencies [6c132ee]
- Updated dependencies [efa3c7e]
  - kibi-cli@0.15.0

## 0.4.7

### Patch Changes

- Updated dependencies [48b65b9]
- Updated dependencies [f1db710]
- Updated dependencies [439cb2e]
- Updated dependencies [cb8d977]
- Updated dependencies [224f18b]
  - kibi-cli@0.14.0

## 0.4.6

### Patch Changes

- Updated dependencies
  - kibi-cli@0.13.0

## 0.4.5

### Patch Changes

- Updated dependencies
  - kibi-cli@0.12.0

## 0.4.4

### Patch Changes

- VS Code users no longer see brief notifications or a latest-brief command from the extension. The extension remains focused on the Kibi knowledge base tree and MCP integration. Removed brief configuration no longer implies any VS Code notification behavior.

  Technical summary:

  - Regenerate the VS Code extension bundle after removing brief watcher, command, and virtual document provider code.
  - Keep tree view, CodeLens, and MCP configuration surfaces intact.

- Updated dependencies
  - kibi-cli@0.11.3

## 0.4.3

### Patch Changes

- f8a3a88: This update introduces a split symbol coordinate workflow that separates logical symbol definitions from their physical source locations. Symbol coordinates are now managed in `documentation/symbol-coordinates.yaml`, which improves git diff readability and reduces merge conflicts when only line numbers change. The `kibi sync` command now supports a `--refresh-symbol-coordinates` flag to explicitly update these locations.

  - **kibi-cli**: Added `--refresh-symbol-coordinates` flag to `kibi sync` and updated pre-commit hooks to enforce coordinate staging.
  - **kibi-mcp**: Updated symbol resolution logic to read from the new split coordinate manifest.
  - **kibi-opencode**: Updated background sync behavior and documentation to support the split manifest workflow.
  - **kibi-vscode**: Updated the symbol resolver to consume the split `symbol-coordinates.yaml` file for navigation and hover features.

- Updated dependencies [f8a3a88]
- Updated dependencies [d783b67]
  - kibi-cli@0.11.0

## 0.4.2

### Patch Changes

- Updated dependencies [5f715a5]
  - kibi-cli@0.10.0

## 0.4.1

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - kibi-cli@0.9.0

## 0.4.0

### Minor Changes

- 4746f3f: Briefs no longer surface internal task-tracking artifacts (such as `.sisyphus/boulder.json`) as if they were meaningful project knowledge. Notifications are now specific-or-silent: a toast only appears when the brief can say what changed and why it matters. Previously, any `.sisyphus/` file edit could trigger a brief with generic content and produce a vague "a brief is available" notification regardless of whether it contained real domain context.
  - `kibi-cli`: adds `isOperationalArtifactPath(pathLike)` helper, exported as `kibi-cli/operational-artifacts`, matching `.sisyphus/**` paths as operational task-tracking artifacts
  - `kibi-mcp`: filters operational artifact sources, entities, and citations before brief content is assembled so `.sisyphus/**` changes never appear in brief entities, citations, prompt blocks, or TLDRs
  - `kibi-opencode`: suppresses brief eligibility for operational-only source changes; adds specificity gate to toast delivery so generic/operational envelopes do not trigger notifications
  - `kibi-vscode`: applies same specific-or-silent semantics to VS Code brief watcher so generic/operational envelopes do not call `showInformationMessage`

### Patch Changes

- Updated dependencies [4746f3f]
- Updated dependencies [7880675]
- Updated dependencies [2a00e15]
- Updated dependencies [8d8ebf6]
  - kibi-cli@0.8.0

## 0.3.0

### Minor Changes

- b9ef9a2: Add shared brief configuration defaults for automatic TUI delivery across Kibi clients. The CLI now reads and exposes brief config from `.kb/config.json` with sensible boolean defaults (all enabled), the OpenCode plugin delivers idle brief summaries via toast notification with automatic prompt append and auto-submit, and the VS Code extension gates notifications by the shared brief policy. This provides a unified, zero-config experience for teams using multiple Kibi clients.

### Patch Changes

- 699a482: Create append-only contract documentation and release metadata for the Kibi briefing schema-2.0 session-delta migration. This update introduces high-fidelity change tracking anchored to the session start, prioritized change narratives for MCP-cited entities, and deterministic filename-based brief selection for VS Code.
- 7bcd57e: Improve idle-brief delivery timing and deduplication across OpenCode TUI and VS Code channels. The OpenCode plugin now syncs before idle briefing, waits for the idle work burst to settle, handles sync-only KB changes, and persists TUI-seen brief hashes so delivered briefs do not replay after restart while VS Code can still receive unread brief files.
- 3aad975: Document render-first idle briefing behavior and mark deprecated config keys. The OpenCode and VS Code READMEs now reflect the shift from notification-based delivery to render-first briefings. Several legacy configuration knobs (`briefs.tui.toast`, `briefs.tui.appendPrompt`, `ux.briefs.autoSubmit`) are now marked as deprecated/no-op for idle rendering while remaining parseable for compatibility. Shared channel gating in `.kb/config.json` remains the authoritative source of truth.
- Improve user-facing briefing delivery to emphasize domain-impact prose over operator metadata. This removes low-value sections (session/unread/next-step style cues), introduces consistent narrative sections (what changed, why it matters, project knowledge impact), and updates TUI/VSCode rendering to keep interpretation notes descriptive rather than directive.

## 0.2.3

### Patch Changes

- 7309d18: Fix cross-test mock leakage by adding dependency injection seam to `KibiHoverProvider`. The constructor now accepts an optional 4th parameter `deps?: Partial<HoverProviderDeps>` for injecting CLI executor and markdown builder functions during testing.

## 0.2.2

### Patch Changes

- Initial changelog entry for changesets integration
