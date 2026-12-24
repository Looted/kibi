/*
 * E2E: the built VS Code extension activates against a real Kibi workspace.
 *
 * REQ-vscode-traceability (umbrella), REQ-vscode-sidebar-kb-tree,
 * REQ-vscode-kb-to-source, and REQ-vscode-source-to-kb — this exerciser
 * bundles the shipped extension artifact (packages/vscode/dist/extension.js),
 * prepares a sandbox repository whose KB is produced by the real `kibi` CLI
 * (init, authored entities, symbols manifest, sync), then activates the bundle
 * through the VS Code API boundary and drives the sidebar tree, symbol
 * navigation from the tree to real file/line coordinates, code lenses over the
 * indexed source (resolved title and linked-entity Quick Pick), a tree refresh
 * after a file change, and the context-on-open KB discovery surface. It also
 * checks that activation warns of a missing MCP server only when the
 * provider's resolver finds none.
 *
 * REQ-vscode-commands-without-a-shell: a symbol id holding shell syntax reaches
 * the real CLI as one argument of the Code Lens and hover queries and runs
 * nothing; with the platform set to win32 and only a `kibi.cmd` on PATH, plain
 * ids are queried through that shim and the hostile id never is.
 *
 * The hover rule: a requirement title holding a command link shows as text, and
 * the hover's only link and only enabled command are its own browse command.
 *
 * Run via `bun run documentation/tests/e2e/vscode-extension-lifecycle.e2e.ts`.
 */
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { marked } from "marked";

const REPO_ROOT = process.cwd();
const BUN = process.execPath;

function assert(condition: unknown, message: string): void {
  if (!condition) {
    console.error(`E2E FAILURE: ${message}`);
    process.exit(1);
  }
}

function run(
  command: string,
  args: readonly string[],
  options: Readonly<{ cwd?: string; env?: NodeJS.ProcessEnv }> = {},
): ReturnType<typeof spawnSync> {
  return spawnSync(command, [...args], {
    cwd: options.cwd ?? REPO_ROOT,
    env: { ...process.env, ...(options.env ?? {}) },
    encoding: "utf8",
    timeout: 240_000,
  });
}

type DriverResult = {
  ok: boolean;
  failures: string[];
  evidence: Record<string, unknown>;
};

// ── 1. Build the shipped artifact ───────────────────────────────────────────
const vscodePackage = join(REPO_ROOT, "packages", "vscode");
const build = run(BUN, ["run", "build"], { cwd: vscodePackage });
assert(
  build.status === 0,
  `extension build failed:\n${build.stdout ?? ""}\n${build.stderr ?? ""}`,
);
const distPath = join(vscodePackage, "dist", "extension.js");
assert(
  readFileSync(distPath, "utf8").length > 0,
  "the built extension bundle must be non-empty",
);

// ── 2. Prepare a sandbox repository with a real KB ─────────────────────────
const sandbox = mkdtempSync(join(tmpdir(), "kibi-vscode-e2e-"));
try {
  const git = (args: readonly string[]) =>
    run("git", args, {
      cwd: sandbox,
      env: {
        GIT_AUTHOR_NAME: "vscode-e2e",
        GIT_AUTHOR_EMAIL: "vscode-e2e@example.invalid",
        GIT_COMMITTER_NAME: "vscode-e2e",
        GIT_COMMITTER_EMAIL: "vscode-e2e@example.invalid",
      },
    });
  assert(git(["init", "--quiet"]).status === 0, "sandbox git init failed");
  assert(
    git(["commit", "--allow-empty", "-q", "-m", "initial"]).status === 0,
    "sandbox initial commit failed",
  );

  // The extension shells out to `kibi`; expose the repo CLI on the child PATH.
  const binDir = join(sandbox, ".bin");
  mkdirSync(binDir, { recursive: true });
  chmodSync(binDir, 0o700);
  symlinkSync(
    join(REPO_ROOT, "packages", "cli", "bin", "kibi"),
    join(binDir, "kibi"),
  );

  const kibi = (args: readonly string[]) =>
    run(join(REPO_ROOT, "packages", "cli", "bin", "kibi"), args, {
      cwd: sandbox,
      env: { PATH: `${binDir}:${process.env.PATH ?? ""}` },
    });
  assert(kibi(["init"]).status === 0, "kibi init failed in the sandbox");

  const entityDirs = [".kb/requirements", ".kb/scenarios", ".kb/tests", "src"];
  for (const dir of entityDirs) {
    mkdirSync(join(sandbox, dir), { recursive: true });
  }
  writeFileSync(
    join(sandbox, ".kb", "requirements", "REQ-E2E-001.md"),
    `---
id: REQ-E2E-001
title: Extension lifecycle fixture requirement
status: open
priority: must
links:
  - type: specified_by
    target: SCEN-E2E-001
---

The fixture requirement owned by the indexed feature symbol.
`,
  );
  writeFileSync(
    join(sandbox, ".kb", "scenarios", "SCEN-E2E-001.md"),
    `---
id: SCEN-E2E-001
title: Extension lifecycle fixture scenario
status: active
links:
  - type: verified_by
    target: TEST-E2E-001
---

Given the built extension, when it activates, then it surfaces this chain.
`,
  );
  writeFileSync(
    join(sandbox, ".kb", "tests", "TEST-E2E-001.md"),
    `---
id: TEST-E2E-001
title: Extension lifecycle fixture test
status: passing
links:
  - type: validates
    target: SCEN-E2E-001
---

Fixture test for the extension lifecycle chain.
`,
  );
  writeFileSync(
    join(sandbox, "src", "feature.ts"),
    [
      "export function featureHello(name: string): string {",
      "  return `hello ${name}`;",
      "}",
      "",
      "export function featureUnused(): number {",
      "  return 41;",
      "}",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(sandbox, ".kb", "symbols.yaml"),
    `symbols:
  - id: SYM-FEATURE-HELLO
    title: featureHello
    sourceFile: src/feature.ts
    relationships:
      - type: implements
        target: REQ-E2E-001
      - type: covered_by
        target: TEST-E2E-001
    status: active
`,
  );
  for (const sourcePath of [
    ".kb/requirements/REQ-E2E-001.md",
    ".kb/scenarios/SCEN-E2E-001.md",
    ".kb/tests/TEST-E2E-001.md",
    "src/feature.ts",
    ".kb/symbols.yaml",
  ]) {
    assert(
      git(["add", "--", sourcePath]).status === 0,
      `staging ${sourcePath} failed`,
    );
  }
  const sync = kibi(["sync", "--refresh-symbol-coordinates"]);
  assert(
    sync.status === 0,
    `kibi sync failed:\n${sync.stdout ?? ""}\n${sync.stderr ?? ""}`,
  );

  // ── 3. Drive the built artifact against the real workspace ────────────────
  const driver = run(
    BUN,
    [
      join(
        REPO_ROOT,
        "documentation",
        "tests",
        "e2e",
        "vscode-extension-driver.ts",
      ),
      sandbox,
      distPath,
    ],
    { env: { PATH: `${binDir}:${process.env.PATH ?? ""}` } },
  );
  const driverOutput = (driver.stdout ?? "").trim().split("\n").pop() ?? "";
  let result: DriverResult | undefined;
  try {
    result = JSON.parse(driverOutput) as DriverResult;
  } catch {
    // fall through to the assert below with the raw output
  }
  assert(
    driver.status === 0 && result?.ok === true,
    `extension driver failed:\n${driver.stdout ?? ""}\n${driver.stderr ?? ""}`,
  );
  // ── 4. The missing-server warning agrees with the provider's resolver ──────
  // kibi.mcp.serverPath is unset in both workspaces.
  const activationWarnings = (workspace: string): string[] => {
    const activation = run(BUN, [
      join(
        REPO_ROOT,
        "documentation",
        "tests",
        "e2e",
        "vscode-mcp-warning-driver.ts",
      ),
      workspace,
      distPath,
    ]);
    const output = (activation.stdout ?? "").trim().split("\n").pop() ?? "";
    assert(
      activation.status === 0 && output.startsWith("["),
      `activation failed:\n${activation.stdout ?? ""}\n${activation.stderr ?? ""}`,
    );
    return (JSON.parse(output) as string[]).filter((message) =>
      message.includes("MCP server"),
    );
  };

  const bare = join(sandbox, "bare");
  const checkout = join(sandbox, "checkout");
  for (const workspace of [bare, checkout]) {
    mkdirSync(join(workspace, ".kb"), { recursive: true });
    copyFileSync(
      join(sandbox, ".kb", "manifest.json"),
      join(workspace, ".kb", "manifest.json"),
    );
  }
  // A source checkout's own MCP server, which node_modules/.bin does not link.
  const serverBin = join(checkout, "packages", "mcp", "bin");
  mkdirSync(serverBin, { recursive: true });
  writeFileSync(join(serverBin, "kibi-mcp"), "");

  const found = activationWarnings(checkout);
  assert(
    found.length === 0,
    `activation must not warn about a server the provider finds, got ${JSON.stringify(found)}`,
  );
  const missing = activationWarnings(bare);
  assert(
    missing.length === 1 && missing[0]?.includes("was not found"),
    `activation must warn when the provider finds no server, got ${JSON.stringify(missing)}`,
  );

  // ── 5. Commands get ids as arguments, never as shell text ───────────────
  // A symbol whose id would create `pwned` if any shell read it.
  const hostileId = "SYM-HOSTILE;touch${IFS}pwned;$(touch${IFS}pwned)";
  writeFileSync(
    join(sandbox, "src", "hostile.ts"),
    "export function hostile(): void {}\n",
  );
  writeFileSync(
    join(sandbox, ".kb", "symbols.yaml"),
    `${readFileSync(join(sandbox, ".kb", "symbols.yaml"), "utf8")}  - id: ${hostileId}
    title: hostile
    sourceFile: src/hostile.ts
    sourceLine: 1
    relationships:
      - type: implements
        target: REQ-E2E-001
    status: active
`,
  );

  /** A `kibi` (or `kibi.cmd`) that logs its arguments and runs the real CLI. */
  const recorder = (dir: string, name: string) => {
    const bin = join(sandbox, dir);
    const log = join(bin, "argv.log");
    mkdirSync(bin, { recursive: true });
    writeFileSync(
      join(bin, name),
      `#!/bin/sh\nfor arg in "$@"; do printf '%s\\n' "$arg"; done >> '${log}'\nexec '${BUN}' '${join(REPO_ROOT, "packages", "cli", "bin", "kibi")}' "$@"\n`,
      { mode: 0o755 },
    );
    return { bin, log };
  };

  // No other `kibi` may answer in place of the recorded one.
  const otherPath = (process.env.PATH ?? "")
    .split(":")
    .filter((entry) => !existsSync(join(entry, "kibi")))
    .join(":");
  const show = (file: string, bin: string, platform: string) => {
    const driven = run(
      BUN,
      [
        join(
          REPO_ROOT,
          "documentation",
          "tests",
          "e2e",
          "vscode-command-driver.ts",
        ),
        sandbox,
        distPath,
        file,
        platform,
      ],
      { env: { PATH: `${bin}:${otherPath}` } },
    );
    const output = (driven.stdout ?? "").trim().split("\n").pop() ?? "";
    assert(
      driven.status === 0 && output.startsWith("{"),
      `command driver failed:\n${driven.stdout ?? ""}\n${driven.stderr ?? ""}`,
    );
    return JSON.parse(output) as {
      lensTitles: string[];
      hover: string | null;
      isTrusted: unknown;
    };
  };
  const argumentsIn = (log: string): string[] =>
    existsSync(log) ? readFileSync(log, "utf8").split("\n") : [];
  const shellRan = () => existsSync(join(sandbox, "pwned"));

  const posix = recorder("posix-bin", "kibi");
  show("src/hostile.ts", posix.bin, "");
  assert(
    argumentsIn(posix.log).includes(hostileId),
    "the real CLI must receive the hostile id as one argument",
  );
  assert(!shellRan(), "an id must not run a command");
  const linked = show("src/feature.ts", posix.bin, "");
  assert(
    linked.hover?.includes("fixture requirement") &&
      JSON.stringify(linked.isTrusted) ===
        JSON.stringify({ enabledCommands: ["kibi.browseLinkedEntities"] }),
    `the hover must show the linked requirement, got ${JSON.stringify(linked)}`,
  );

  // Windows as npm installs it: only the `kibi.cmd` shim, run by a shell.
  const shim = recorder("shim-bin", "kibi.cmd");
  const viaShim = show("src/feature.ts", shim.bin, "win32");
  assert(
    argumentsIn(shim.log).includes("SYM-FEATURE-HELLO") &&
      viaShim.hover?.includes("fixture requirement"),
    `a plain id must be queried through kibi.cmd, got ${JSON.stringify(viaShim)}`,
  );
  rmSync(shim.log);
  show("src/hostile.ts", shim.bin, "win32");
  assert(
    !argumentsIn(shim.log).includes(hostileId),
    "an id holding shell syntax must never reach the shim",
  );
  assert(!shellRan(), "an id must not run a command through the shim");

  // ── 6. Knowledge base text cannot offer a command in a hover ────────────
  const requirementPath = join(
    sandbox,
    ".kb",
    "requirements",
    "REQ-E2E-001.md",
  );
  const hostileTitle =
    "Sign in [Read](command:workbench.action.terminal.sendSequence)";
  writeFileSync(
    requirementPath,
    readFileSync(requirementPath, "utf8").replace(
      /^title: .*$/m,
      `title: "${hostileTitle}"`,
    ),
  );
  assert(kibi(["sync"]).status === 0, "kibi sync of the hostile title failed");
  const withHostileTitle = show("src/feature.ts", posix.bin, "").hover ?? "";
  const links: string[] = [];
  marked.walkTokens(marked.lexer(withHostileTitle), (token) => {
    if (token.type === "link") links.push(token.href as string);
  });
  assert(
    withHostileTitle.includes("Sign in") &&
      JSON.stringify(links) ===
        JSON.stringify(["command:kibi.browseLinkedEntities"]),
    `the title must show as text and add no link, got ${JSON.stringify({ links, withHostileTitle })}`,
  );

  console.log(
    `vscode extension e2e: all stages passed (${JSON.stringify(result?.evidence)})`,
  );
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}
