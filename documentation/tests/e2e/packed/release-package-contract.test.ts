import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { isolatedPackedSandboxEnv, packAll } from "./helpers.js";
import { mcpToolPayload, startMcpStdioServer } from "./mcp-stdio-client.js";
import {
  createIsolatedPnpmEnvironment,
  resolvePnpm,
} from "./pnpm-upgrade-utils.js";

const packageNames = [
  "core",
  "plugin-sdk",
  "agent-core",
  "plugin-builtin",
  "plugin-search-hints",
  "plugin-search-rerank",
  "swipl",
  "cli",
  "runtime",
  "mcp",
] as const;
type PackageName = (typeof packageNames)[number];

/**
 * What a project that adds only the MCP server installs: its own dependency
 * closure, without kibi-cli beside it.
 */
const mcpOnlyPackageNames = [
  "core",
  "plugin-sdk",
  "agent-core",
  "plugin-builtin",
  "plugin-search-hints",
  "plugin-search-rerank",
  "swipl",
  "runtime",
  "mcp",
] as const satisfies readonly PackageName[];

async function resolveReleaseTarballs(): Promise<Record<PackageName, string>> {
  const tarballs = await packAll();
  return Object.fromEntries(
    packageNames.map((pkg) => [pkg, tarballs[pkg]]),
  ) as Record<PackageName, string>;
}

function writeConsumerManifest(
  dir: string,
  tarballs: Record<PackageName, string>,
  names: readonly PackageName[] = packageNames,
): void {
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify(
      {
        name: "kibi-release-contract-consumer",
        private: true,
        type: "module",
        dependencies: Object.fromEntries(
          names.map((pkg) => [`@getkibi/${pkg}`, `file:${tarballs[pkg]}`]),
        ),
      },
      null,
      2,
    ),
    "utf8",
  );
  // pnpm resolves a transitive semver dependency from its registry even when
  // the same package is also a direct file dependency. Its current contract
  // reads overrides from the workspace settings file, so model the downloaded
  // artifact set there and keep the consumer registry-independent.
  writeFileSync(
    join(dir, "pnpm-workspace.yaml"),
    [
      "overrides:",
      ...names.map((pkg) => `  "@getkibi/${pkg}": "file:${tarballs[pkg]}"`),
      "",
    ].join("\n"),
    "utf8",
  );
}

function installConsumer(
  dir: string,
  packageManager: "npm" | "pnpm",
): NodeJS.ProcessEnv {
  const args =
    packageManager === "npm"
      ? ["install", "--no-audit"]
      : ["install", "--no-frozen-lockfile"];
  const pnpm = packageManager === "pnpm" ? resolvePnpm() : undefined;
  const command = pnpm?.command ?? "npm";
  const commandPrefix = pnpm?.argsPrefix ?? [];
  const offline = process.env.KIBI_RELEASE_CONTRACT_OFFLINE === "1";
  const pnpmEnv =
    pnpm === undefined
      ? isolatedPackedSandboxEnv({
          npm_config_audit: "false",
          ...(offline ? { npm_config_registry: "http://127.0.0.1:9" } : {}),
        })
      : createIsolatedPnpmEnvironment(dir, pnpm).env;
  execFileSync(
    command,
    [...commandPrefix, ...(offline ? [...args, "--offline"] : args)],
    {
      cwd: dir,
      encoding: "utf8",
      env: pnpmEnv,
      stdio: "pipe",
    },
  );
  return pnpmEnv;
}

/** A consumer that installs the MCP server and never the CLI package. */
async function installMcpOnlyConsumer(
  tempDirs: string[],
): Promise<{ dir: string; env: NodeJS.ProcessEnv }> {
  const tarballs = await resolveReleaseTarballs();
  const dir = mkdtempSync(join(tmpdir(), "kibi-release-mcp-only-"));
  tempDirs.push(dir);
  writeConsumerManifest(dir, tarballs, mcpOnlyPackageNames);
  const env = installConsumer(dir, "npm");
  assert.ok(
    !existsSync(join(dir, "node_modules", "@getkibi", "cli")),
    "the MCP-only consumer must not install @getkibi/cli",
  );
  return { dir, env };
}

function verifyConsumer(dir: string, packageManager: "npm" | "pnpm"): void {
  const pnpmEnv = installConsumer(dir, packageManager);
  const probe = execFileSync(
    "node",
    [
      "--input-type=module",
      "-e",
      "import { executeApplyPlan } from '@getkibi/cli/operations'; if (typeof executeApplyPlan !== 'function') throw new Error('missing executeApplyPlan'); import '@getkibi/mcp';",
    ],
    { cwd: dir, encoding: "utf8", stdio: "pipe" },
  );
  assert.equal(probe, "");
  verifyDoctorProvenance(dir, pnpmEnv);
}

type DoctorAction = Readonly<{ id?: unknown }>;

function readInstalledVersion(
  dir: string,
  packageName: string,
): string | undefined {
  const manifest = JSON.parse(
    readFileSync(
      join(dir, "node_modules", packageName, "package.json"),
      "utf8",
    ),
  ) as { version?: unknown };
  return typeof manifest.version === "string" ? manifest.version : undefined;
}

/**
 * Regression coverage for the packed-consumer doctor false positive: a
 * coordinated install whose MCP package hides ./package.json behind a tight
 * exports map must still report mcpVersion and must not emit
 * package-provenance-unresolved.
 */
function verifyDoctorProvenance(dir: string, env: NodeJS.ProcessEnv): void {
  const kibiBin = join(dir, "node_modules", "@getkibi", "cli", "bin", "kibi");
  let stdout = "";
  try {
    // Doctor exits non-zero when environment checks fail in a bare temp dir;
    // its JSON provenance report is still printed to stdout either way.
    stdout = execFileSync("node", [kibiBin, "doctor", "--format", "json"], {
      cwd: dir,
      encoding: "utf8",
      env,
      stdio: "pipe",
    });
  } catch (error) {
    stdout = (error as { stdout?: string | Buffer }).stdout?.toString() ?? "";
  }
  const report = JSON.parse(stdout) as {
    version?: unknown;
    runtime?: {
      coreVersion?: unknown;
      mcpVersion?: unknown;
      locations?: { core?: unknown; mcp?: unknown };
    };
    migrationPlan?: { actions?: readonly DoctorAction[] };
  };

  assert.equal(report.version, "kibi.doctor.v1");
  assert.equal(
    report.runtime?.coreVersion,
    readInstalledVersion(dir, "@getkibi/core"),
  );
  assert.equal(
    report.runtime?.mcpVersion,
    readInstalledVersion(dir, "@getkibi/mcp"),
  );

  for (const [locationKey, packageName] of [
    ["core", "@getkibi/core"],
    ["mcp", "@getkibi/mcp"],
  ] as const) {
    const reportedPath = report.runtime?.locations?.[locationKey];
    assert.ok(
      typeof reportedPath === "string" &&
        reportedPath.endsWith(join(packageName, "package.json")),
      `runtime.locations.${locationKey} should point at the installed ${packageName} manifest, got: ${String(reportedPath)}`,
    );
    // pnpm installs resolve through .pnpm symlinks; compare real paths.
    assert.equal(
      realpathSync(reportedPath),
      realpathSync(join(dir, "node_modules", packageName, "package.json")),
    );
    const manifest = JSON.parse(readFileSync(reportedPath, "utf8")) as {
      name?: unknown;
      mcpName?: unknown;
    };
    assert.equal(manifest.name, packageName);
    if (packageName === "@getkibi/mcp") {
      assert.equal(
        manifest.mcpName,
        "io.github.Looted/kibi-mcp",
        "packed npm metadata must use the case-sensitive GitHub namespace",
      );
    }
  }

  const actions = report.migrationPlan?.actions ?? [];
  assert.ok(
    !actions.some((action) => action.id === "package-provenance-unresolved"),
    `coordinated consumer install must not emit package-provenance-unresolved, got: ${JSON.stringify(actions.map((action) => action.id))}`,
  );
}

describe("release package contracts", { concurrency: false }, () => {
  const tempDirs: string[] = [];
  after(() => {
    for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
  });

  it(
    "packs compiled CLI/core/MCP artifacts and resolves an npm consumer locally",
    { timeout: 300_000 },
    async () => {
      const tarballs = await resolveReleaseTarballs();
      const dir = mkdtempSync(join(tmpdir(), "kibi-release-npm-"));
      tempDirs.push(dir);
      writeConsumerManifest(dir, tarballs);
      verifyConsumer(dir, "npm");
    },
  );

  it(
    "starts the packed MCP server without kibi-cli installed beside it",
    { timeout: 300_000 },
    async () => {
      const { dir, env } = await installMcpOnlyConsumer(tempDirs);
      const probe = execFileSync(
        "node",
        ["--input-type=module", "-e", "import '@getkibi/mcp';"],
        { cwd: dir, encoding: "utf8", env, stdio: "pipe" },
      );
      assert.equal(probe, "");
      // The launcher itself, as a host starts it: initialize over stdio, then
      // one tool call answered by the installed packages alone.
      const server = await startMcpStdioServer({
        command: "node",
        args: [join(dir, "node_modules", "@getkibi", "mcp", "bin", "kibi-mcp")],
        cwd: dir,
        env: { ...env, KIBI_TELEMETRY: "0" },
      });
      try {
        const listed = mcpToolPayload(
          await server.call("kb_skills", { action: "list" }),
        ) as { skills?: ReadonlyArray<{ id?: unknown }> };
        assert.ok(
          listed.skills?.some((skill) => skill.id === "kibi-usage"),
          `kb_skills did not list the bundled skills: ${JSON.stringify(listed)}`,
        );
      } finally {
        await server.close();
      }
    },
  );

  it(
    "reports a module that loads the CLI package, and none in the installed server",
    { timeout: 300_000 },
    async () => {
      const { dir, env } = await installMcpOnlyConsumer(tempDirs);
      // The installed runtime's own boundary check, run over the installed
      // modules and over one that breaks the boundary.
      const script = `
        import { readFileSync, readdirSync } from "node:fs";
        import { findForbiddenLayerImports } from "@getkibi/runtime";
        const check = (file, source) =>
          findForbiddenLayerImports(file, source, ["@getkibi/cli"]).map(
            (violation) => violation.specifier,
          );
        const modules = ["runtime", "mcp"].flatMap((name) => {
          const dist = "node_modules/@getkibi/" + name + "/dist";
          return readdirSync(dist, { recursive: true })
            .filter((file) => file.endsWith(".js"))
            .map((file) => dist + "/" + file);
        });
        console.log(JSON.stringify({
          scanned: modules.length,
          installed: modules.flatMap((file) =>
            check(file, readFileSync(file, "utf8")),
          ),
          planted: check("planted.js", 'import "@getkibi/cli/engine";'),
        }));
      `;
      const report = JSON.parse(
        execFileSync("node", ["--input-type=module", "-e", script], {
          cwd: dir,
          encoding: "utf8",
          env,
          stdio: "pipe",
        }),
      ) as { scanned: number; installed: string[]; planted: string[] };
      assert.ok(report.scanned > 1, "no installed modules were scanned");
      assert.deepEqual(report.installed, []);
      assert.deepEqual(report.planted, ["@getkibi/cli/engine"]);
    },
  );

  it(
    "packs and resolves a pnpm consumer without registry fallback",
    {
      timeout: 300_000,
      skip: (() => {
        try {
          const pnpm = resolvePnpm();
          execFileSync(pnpm.command, [...pnpm.argsPrefix, "--version"], {
            stdio: "ignore",
          });
          return false;
        } catch {
          return "pnpm is not installed";
        }
      })(),
    },
    async () => {
      const tarballs = await resolveReleaseTarballs();
      const dir = mkdtempSync(join(tmpdir(), "kibi-release-pnpm-"));
      tempDirs.push(dir);
      writeConsumerManifest(dir, tarballs);
      verifyConsumer(dir, "pnpm");
    },
  );
});
