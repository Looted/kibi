# Kibi VS Code Extension

VS Code extension for Kibi, the requirements framework for AI coding agents, providing TreeView visualization of knowledge entities and MCP integration.

## Features

- **TreeView Explorer**: Visualize your Kibi knowledge base entities in the VS Code sidebar
- **Entity Types**: Browse Requirements, Scenarios, Tests, ADRs, Flags, Events, and Symbols
- **MCP Integration**: Built-in Model Context Protocol server for AI assistant integration
- **Workspace Detection**: Auto-activates when a workspace folder contains `.kb/manifest.json`
- **Requirements signoff**: When an agent runs `kibi signoff`, a notification offers the view, and **Kibi: Show Requirements Signoff** opens the requirements summary or the decisions waiting for you in a panel that refreshes as the agent updates it

## Installation

### From GitHub Releases

1. Go to the [GitHub Releases](https://github.com/Looted/kibi/releases) page
2. Download the latest `kibi-vscode-x.x.x.vsix` attached to any release
3. Install via one of:
   - **Command Palette**: `Ctrl+Shift+P` → `Extensions: Install from VSIX...` → select the file
   - **CLI**: `code --install-extension kibi-vscode-x.x.x.vsix`

Every GitHub release includes the latest VS Code extension build as a `.vsix` artifact.

### Development Installation

```bash
cd /path/to/kibi
bun install
bun run --cwd packages/vscode build
bun run --cwd packages/vscode package
code --install-extension kibi-vscode-*.vsix
```

## Usage

1. Open a workspace containing a `.kb` directory
2. The Kibi Knowledge Base panel will appear in the Explorer sidebar
3. Expand entity categories to view their contents
4. Use the refresh button to reload the tree view

## Entity Types

- **📋 Requirements**: System requirements and specifications
- **📝 Scenarios**: Use cases and business scenarios  
- **✅ Tests**: Test definitions and cases
- **📖 ADRs**: Architectural Decision Records
- **🚩 Flags**: Feature flags and configuration
- **📅 Events**: Domain events and system events
- **🔤 Symbols**: Code symbols and references

## Configuration

The extension provides the following configuration settings:

### `kibi.mcp.serverPath`

**Type:** `string`  
**Default:** `""` (empty)

Absolute path to the kibi-mcp executable. Examples:
- `/path/to/kibi/packages/mcp/bin/kibi-mcp` (local clone)
- `/usr/local/bin/kibi-mcp` (global installation)

If left empty, the extension looks for the server in this order:

1. `node_modules/.bin/kibi-mcp` in the workspace.
2. `packages/mcp/bin/kibi-mcp` in the workspace, run with `node`, only when the workspace has `.kb/manifest.json`. This is for a Kibi source checkout.
3. `kibi-mcp` on your PATH or in a common install location.

The first two run code from the workspace. VS Code keeps the extension disabled in Restricted Mode, so that happens only in a workspace you trust.

### Activation and `KIBI_WORKSPACE_ROOT`

The extension activates on startup only when a workspace folder has `.kb/manifest.json` at its root. With no folder open, `KIBI_WORKSPACE_ROOT` can still name a Kibi project, but nothing activates the extension until you open the Kibi view or run one of its commands.

#### Finding the correct path

**Option 1: Check your PATH**
```bash
which kibi-mcp
# or on Windows:
where kibi-mcp
```

**Option 2: Point to your Kibi clone**
If you have the Kibi repository cloned locally:
```bash
# Replace /path/to/kibi with your actual clone path
/path/to/kibi/packages/mcp/bin/kibi-mcp
```

**Option 3: Install globally**
If you've installed Kibi globally, the path might be:
- `~/.local/bin/kibi-mcp`
- `~/.bun/bin/kibi-mcp`
- `/usr/local/bin/kibi-mcp`

### Setting the configuration

1. Open VS Code Settings (`Cmd+,` / `Ctrl+,`)
2. Search for "Kibi"
3. Set **Kibi: Mcp: Server Path** to the absolute path of your kibi-mcp executable

Or edit `settings.json` directly:
```json
{
  "kibi.mcp.serverPath": "/path/to/kibi/packages/mcp/bin/kibi-mcp"
}
```

## MCP Integration

This extension includes MCP (Model Context Protocol) server integration for AI assistant interaction with your knowledge base. The extension relies on the curated public MCP surface, using `kb_search` for discovery and `kb_query` for source-linked exact lookups.

ZR|When branch freshness or reporting matters, the same public surface also exposes `kb_status`, `kb_find_gaps`, `kb_coverage`, and `kb_graph`.

JP|## Current Limitations (v0.1)

## Current Limitations (v0.1)

- TreeView shows placeholder data only
- No actual data loading from `.kb` files
- Basic scaffolding for future enhancements

## Development

### Build

```bash
bun run --cwd packages/vscode build     # Compile extension bundle
bun run --cwd packages/vscode watch     # Watch mode
```

### Package

```bash
bun run --cwd packages/vscode package   # Create VSIX file
```

### Test

```bash
bun run --cwd packages/vscode test       # Run VS Code package tests
```

### Debugging (Extension Host)

1. Build the extension bundle:

```bash
bun run --cwd packages/vscode build
```

2. In VS Code, run the launch config `Run Kibi VS Code Extension` (F5).
3. In the Extension Development Host window, open `View -> Output` and select `Kibi`.
4. Confirm logs include:
   - `Activating Kibi extension...`
   - `CodeLens indicators initialized.`

### Debugging CodeLens (Installed VSIX)

1. Uninstall older `kibi-vscode` versions.
2. Install a single VSIX from `packages/vscode/`.
3. Reload VS Code.
4. Verify these conditions:
   - `editor.codeLens` is enabled.
   - Active file language is one listed under CodeLens Scope.
   - Workspace root contains `.kb/manifest.json` and `.kb/symbols.yaml`.
   - The file path is listed in `symbols.yaml` under `sourceFile`.
5. Check `Developer: Show Running Extensions` and confirm `kibi-vscode` is active.
6. If lenses still do not appear, capture:
   - `Kibi` output channel logs
   - `Help -> Toggle Developer Tools` console errors

### CodeLens Scope

- CodeLens, hovers and code actions are registered for TypeScript, JavaScript (with TSX and JSX), Python, Go, Rust, Java, C#, PHP, C, C++, shell scripts, Ruby, GDScript, Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell, Zig, Terraform, HCL and Prolog.
- CodeLens appears only for symbols whose `sourceFile` in `symbols.yaml` resolves to the currently opened file path.

## Contributing

This extension is part of the larger Kibi project. See the main repository for contribution guidelines.

## License

AGPL-3.0-or-later - See LICENSE file for details.
