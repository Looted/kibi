import { describe, expect, test } from "bun:test";

// Dependabot bumps the checkout SHA; assert the pinning shape (full 40-hex commit SHA), not one value.
const CHECKOUT_PINNED = /actions\/checkout@[0-9a-f]{40}(?![0-9a-f])/;
const PLACEHOLDER_CHECKOUT_SHA = "0".repeat(40);
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PACKAGE_CATALOG, PUBLISHABLE_DIRS } from "../package-catalog.ts";

const WORKFLOW_PATH = join(
  import.meta.dir,
  "..",
  "..",
  ".github",
  "workflows",
  "publish.yml",
);
const SELECTIVE_PUBLISH_PATH = join(
  import.meta.dir,
  "..",
  "publish-selective.sh",
);

/**
 * Extract the text block for a named job from a GitHub Actions YAML workflow.
 * Returns everything from `  jobName:` to the next top-level job start (line
 * starting with exactly two spaces + a lowercase letter) or EOF.
 */
function extractJobBlock(content: string, jobName: string): string {
  const jobHeader = `  ${jobName}:`;
  const startIdx = content.indexOf(jobHeader);
  if (startIdx === -1) {
    return "";
  }
  // Walk forward to find the next job boundary (next `  [a-z]` at start of line)
  const afterHeader = startIdx + jobHeader.length;
  const nextJobRe = /\n {2}[a-z]/g;
  nextJobRe.lastIndex = afterHeader;
  const match = nextJobRe.exec(content);
  const endIdx = match ? match.index : content.length;
  return content.slice(startIdx, endIdx);
}

// Execute the actual workflow step with npm and sleep isolated in a temp
// workspace. The remaining Node metadata reads use the real executable.
function verifyPublishedMetadata(workflowContent: string, responses: string[]) {
  const block = extractJobBlock(workflowContent, "publish-mcp-registry");
  const step = block.match(
    /- name: Verify the published npm package has the registry name\n(?: {8}[^\n]*\n)*? {8}run: \|\n((?: {10}[^\n]*\n|\n)+)/,
  );
  if (!step?.[1]) throw new Error("npm verification step was not found");
  const script = step[1].replace(/^ {10}/gm, "");
  const root = mkdtempSync(join(tmpdir(), "kibi-registry-visibility-"));
  try {
    mkdirSync(join(root, "packages/mcp"), { recursive: true });
    mkdirSync(join(root, "bin"));
    writeFileSync(
      join(root, "packages/mcp/package.json"),
      JSON.stringify({
        version: "2.1.1",
        mcpName: "io.github.Looted/kibi-mcp",
      }),
    );
    writeFileSync(join(root, "responses"), responses.join("\n"));
    writeFileSync(join(root, "attempts"), "0");
    writeFileSync(join(root, "sleeps"), "");
    writeFileSync(join(root, "arguments"), "");
    writeFileSync(
      join(root, "bin/npm"),
      `#!/bin/bash
set -eu
attempt=$(cat attempts)
attempt=$((attempt + 1))
echo "$attempt" > attempts
echo "$*" >> arguments
response=$(sed -n "\${attempt}p" responses)
case "$response" in
  unavailable|"") echo 'npm error E404 No match found for version 2.1.1' >&2; exit 1 ;;
  missing) exit 0 ;;
  *) echo "$response" ;;
esac
`,
      { mode: 0o755 },
    );
    writeFileSync(
      join(root, "bin/sleep"),
      '#!/bin/bash\necho "$*" >> sleeps\n',
      {
        mode: 0o755,
      },
    );
    const result = spawnSync("bash", ["-e", "-c", script], {
      cwd: root,
      env: {
        ...process.env,
        PATH: `${join(root, "bin")}:${process.env.PATH}`,
      },
      encoding: "utf8",
      timeout: 5000,
    });
    return {
      status: result.status,
      output: result.stdout + result.stderr,
      attempts: Number(readFileSync(join(root, "attempts"), "utf8")),
      sleeps: readFileSync(join(root, "sleeps"), "utf8")
        .trim()
        .split("\n")
        .filter(Boolean),
      arguments: readFileSync(join(root, "arguments"), "utf8"),
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe("publish.yml CI workflow contract", () => {
  const workflowContent = readFileSync(WORKFLOW_PATH, "utf8");
  const selectivePublishContent = readFileSync(SELECTIVE_PUBLISH_PATH, "utf8");

  // ── Existing baseline assertions ────────────────────────────────────
  test("invokes bun run scripts/run-release-state.ts", () => {
    expect(workflowContent).toContain("bun run scripts/run-release-state.ts");
  });

  test("does not set KIBI_RELEASE_MOCK_NPM", () => {
    expect(workflowContent).not.toContain("KIBI_RELEASE_MOCK_NPM");
  });

  test("version-packages combines pending MCP patches into one aligned release", () => {
    const repositoryRoot = join(import.meta.dir, "../..");
    const root = mkdtempSync(join(tmpdir(), "kibi-changesets-release-"));
    try {
      // The seeded release counts as published only through its git tag.
      for (const args of [
        ["init", "-q"],
        [
          "-c",
          "user.name=fixture",
          "-c",
          "user.email=fixture@example.com",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-q",
          "--allow-empty",
          "-m",
          "seed",
        ],
        ["tag", "kibi@2026.11.0"],
      ]) {
        expect(spawnSync("git", args, { cwd: root }).status).toBe(0);
      }
      mkdirSync(join(root, ".changeset"));
      mkdirSync(join(root, "scripts"));
      mkdirSync(join(root, "packages/mcp"), { recursive: true });
      mkdirSync(join(root, "packages/codex/.codex-plugin"), {
        recursive: true,
      });
      const repositoryPackage = JSON.parse(
        readFileSync(join(repositoryRoot, "package.json"), "utf8"),
      );
      writeFileSync(
        join(root, "package.json"),
        JSON.stringify({
          name: "kibi-release-fixture",
          private: true,
          workspaces: ["packages/*"],
          scripts: {
            "version-packages": repositoryPackage.scripts["version-packages"],
          },
        }),
      );
      // The fixture workspace holds only MCP and Codex; fixed groups naming
      // packages it lacks (the @getkibi/swipl family) would fail validation.
      const changesetConfig = JSON.parse(
        readFileSync(join(repositoryRoot, ".changeset/config.json"), "utf8"),
      );
      writeFileSync(
        join(root, ".changeset/config.json"),
        JSON.stringify({ ...changesetConfig, fixed: [] }),
      );
      cpSync(
        join(repositoryRoot, ".changeset/changelog.cjs"),
        join(root, ".changeset/changelog.cjs"),
      );
      cpSync(
        join(repositoryRoot, "scripts/sync-plugin-manifest-versions.ts"),
        join(root, "scripts/sync-plugin-manifest-versions.ts"),
      );
      symlinkSync(
        join(repositoryRoot, "node_modules"),
        join(root, "node_modules"),
        "dir",
      );
      writeFileSync(
        join(root, "packages/mcp/package.json"),
        JSON.stringify({
          name: "@getkibi/mcp",
          version: "2.1.1",
          mcpName: "io.github.Looted/kibi-mcp",
        }),
      );
      writeFileSync(
        join(root, "packages/mcp/server.json"),
        JSON.stringify({
          name: "io.github.Looted/kibi-mcp",
          version: "2.1.1",
          packages: [
            {
              registryType: "npm",
              identifier: "@getkibi/mcp",
              version: "2.1.1",
              runtimeHint: "npx",
              runtimeArguments: [{ type: "positional", value: "--no-install" }],
              transport: { type: "stdio" },
            },
          ],
        }),
      );
      writeFileSync(
        join(root, "packages/codex/package.json"),
        JSON.stringify({
          name: "@getkibi/codex",
          version: "2.0.1",
          dependencies: { "@getkibi/mcp": "^2.1.1" },
        }),
      );
      writeFileSync(
        join(root, "packages/codex/.codex-plugin/plugin.json"),
        JSON.stringify({
          name: "@getkibi/codex",
          version: "2.0.1",
        }),
      );
      // The release manifest step reads every publishable package and the
      // compatibility constants; stub the source files it imports.
      for (const file of [
        "kibi-release.ts",
        "check-release-bumps.ts",
        "changeset-claims.ts",
        "package-catalog.ts",
      ]) {
        cpSync(
          join(repositoryRoot, "scripts", file),
          join(root, "scripts", file),
        );
      }
      mkdirSync(join(root, "packages/cli/src/utils"), { recursive: true });
      writeFileSync(
        join(root, "packages/cli/src/utils/schema-version.ts"),
        "export const LATEST_KB_SCHEMA_VERSION = 13;\n",
      );
      mkdirSync(join(root, "packages/plugin-sdk/src"), { recursive: true });
      writeFileSync(
        join(root, "packages/plugin-sdk/src/protocol.ts"),
        'export const KIBI_PLUGIN_API_VERSION = "kibi.plugin.v1";\n',
      );
      const releasePackages: Record<string, string> = {};
      for (const entry of PACKAGE_CATALOG) {
        if (!entry.publishable) continue;
        const manifestPath = join(root, "packages", entry.dir, "package.json");
        if (entry.dir !== "mcp" && entry.dir !== "codex") {
          mkdirSync(join(root, "packages", entry.dir), { recursive: true });
          writeFileSync(
            manifestPath,
            JSON.stringify({ name: entry.npmName, version: "1.0.0" }),
          );
        }
        releasePackages[entry.npmName] = JSON.parse(
          readFileSync(manifestPath, "utf8"),
        ).version;
      }
      const seededRelease = {
        release: "2026.11.0",
        date: "2026-11-03",
        packages: releasePackages,
        compatibility: {
          kbSchema: { current: 13, migratesFrom: 1 },
          operationProtocol: 1,
          pluginApi: "kibi.plugin.v1",
        },
      };
      writeFileSync(
        join(root, "packages/core/release.json"),
        `${JSON.stringify(seededRelease, null, 2)}\n`,
      );
      mkdirSync(join(root, "releases"));
      writeFileSync(
        join(root, "releases/history.json"),
        `${JSON.stringify([seededRelease], null, 2)}\n`,
      );
      writeFileSync(
        join(root, ".changeset/existing-mcp-fix.md"),
        '---\n"@getkibi/mcp": patch\n"@getkibi/codex": patch\n---\n\n<!-- release: fix -->\n\n**Existing MCP fix.** The server starts.\n',
      );
      writeFileSync(
        join(root, ".changeset/registry-namespace-fix.md"),
        '---\n"@getkibi/mcp": patch\n---\n\n<!-- release: internal, highlight -->\n\n**Registry namespace fix.** The registry id matches.\n',
      );
      const prepared = spawnSync(
        process.execPath,
        ["run", "version-packages"],
        {
          cwd: root,
          env: { ...process.env, KIBI_RELEASE_DATE: "2026-11-04" },
          encoding: "utf8",
          timeout: 30000,
        },
      );
      expect(prepared.status, prepared.stdout + prepared.stderr).toBe(0);
      const mcp = JSON.parse(
        readFileSync(join(root, "packages/mcp/package.json"), "utf8"),
      );
      const registry = JSON.parse(
        readFileSync(join(root, "packages/mcp/server.json"), "utf8"),
      );
      const codex = JSON.parse(
        readFileSync(join(root, "packages/codex/package.json"), "utf8"),
      );
      expect(mcp.version).toBe("2.1.2");
      expect(mcp.mcpName).toBe("io.github.Looted/kibi-mcp");
      expect(registry.name).toBe(mcp.mcpName);
      expect(registry.version).toBe(mcp.version);
      expect(registry.packages[0].version).toBe(mcp.version);
      expect(registry.packages[0].runtimeHint).toBe("npx");
      expect(registry.packages[0].runtimeArguments).toEqual([
        { type: "positional", value: "--no-install" },
      ]);
      expect(registry.packages[0].transport).toEqual({ type: "stdio" });
      expect(codex.version).toBe("2.0.2");
      expect(codex.dependencies["@getkibi/mcp"]).toBe("^2.1.2");
      expect(
        JSON.parse(
          readFileSync(
            join(root, "packages/codex/.codex-plugin/plugin.json"),
            "utf8",
          ),
        ).version,
      ).toBe(codex.version);
      const changelog = readFileSync(
        join(root, "packages/mcp/CHANGELOG.md"),
        "utf8",
      );
      expect(changelog.match(/^## /gm)).toHaveLength(1);
      expect(changelog).toContain("## 2.1.2");
      expect(changelog).toContain("**Existing MCP fix.** The server starts.");
      expect(changelog).toContain(
        "**Registry namespace fix.** The registry id matches.",
      );
      // The release marker feeds the notes only; the changelog stays clean.
      expect(changelog).not.toContain("<!--");
      expect(changelog).not.toContain("release:");
      expect(
        readFileSync(join(root, "packages/codex/CHANGELOG.md"), "utf8"),
      ).toContain(`## ${codex.version}`);
      // The release step bumped @getkibi/core so it ships the new manifest.
      const core = JSON.parse(
        readFileSync(join(root, "packages/core/package.json"), "utf8"),
      );
      expect(core.version).toBe("1.0.1");
      const release = JSON.parse(
        readFileSync(join(root, "packages/core/release.json"), "utf8"),
      );
      expect(release.release).toBe("2026.11.1");
      expect(release.date).toBe("2026-11-04");
      expect(release.packages["@getkibi/mcp"]).toBe("2.1.2");
      expect(release.packages["@getkibi/core"]).toBe("1.0.1");
      expect(
        JSON.parse(
          readFileSync(join(root, "releases/history.json"), "utf8"),
        ).map((entry: { release: string }) => entry.release),
      ).toEqual(["2026.11.1", "2026.11.0"]);
      expect(
        readFileSync(join(root, "packages/core/CHANGELOG.md"), "utf8"),
      ).toContain("Ships the release manifest for Kibi 2026.11.1.");
      expect(
        readFileSync(join(root, "packages/core/CHANGELOG.md"), "utf8"),
      ).not.toContain("<!--");
      const draft = readFileSync(
        join(root, "releases/notes/2026.11.1.md"),
        "utf8",
      );
      expect(draft).toContain("## Highlights");
      expect(draft).toContain(
        "- **Registry namespace fix.** The registry id matches.",
      );
      expect(draft).toContain("## Fixes");
      expect(draft).not.toContain("Release manifest");
      // Re-running the normal command after consuming both Changesets is idempotent.
      const repeated = spawnSync(
        process.execPath,
        ["run", "version-packages"],
        {
          cwd: root,
          env: { ...process.env, KIBI_RELEASE_DATE: "2026-11-04" },
          encoding: "utf8",
          timeout: 30000,
        },
      );
      expect(repeated.status, repeated.stdout + repeated.stderr).toBe(0);
      expect(
        JSON.parse(
          readFileSync(join(root, "packages/mcp/package.json"), "utf8"),
        ).version,
      ).toBe(mcp.version);
      expect(
        readFileSync(join(root, "packages/mcp/CHANGELOG.md"), "utf8"),
      ).toBe(changelog);
      expect(
        JSON.parse(
          readFileSync(join(root, "packages/core/release.json"), "utf8"),
        ).release,
      ).toBe("2026.11.1");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60000);

  // ── check-release ───────────────────────────────────────────────────
  test("check-release: shallow checkout, no full history", () => {
    const block = extractJobBlock(workflowContent, "check-release");
    expect(block).toMatch(CHECKOUT_PINNED);
    expect(block).toContain("fetch-depth: 1");
    expect(block).not.toContain("fetch-depth: 0");
  });

  // ── build-and-check ─────────────────────────────────────────────────
  test("build-and-check: shallow checkout pinned to master", () => {
    const block = extractJobBlock(workflowContent, "build-and-check");
    expect(block).toMatch(CHECKOUT_PINNED);
    expect(block).toContain("fetch-depth: 1");
    expect(block).toContain("ref: refs/heads/master");
    expect(block).not.toContain("fetch-depth: 0");
    expect(block).toMatch(/^\s+run: bun run build$/m);
    expect(block).toContain("scripts/pack-packages.ts --slice publishable");
    expect(block).toContain("packages/runtime/*.tgz");
  });

  test("checks Codex hook bundle drift before build regeneration", () => {
    const block = extractJobBlock(workflowContent, "build-and-check");
    const dependencyInstall = block.indexOf("bun install --frozen-lockfile");
    const driftCheck = block.indexOf(
      "bun run --filter @getkibi/codex check:hook-bundle",
    );
    const packagesBuild = block.search(/\bbun run build\b/);

    expect(dependencyInstall).toBeGreaterThanOrEqual(0);
    expect(driftCheck).toBeGreaterThan(dependencyInstall);
    expect(packagesBuild).toBeGreaterThan(driftCheck);
  });

  test("checks Cursor hook bundle drift before build regeneration", () => {
    const block = extractJobBlock(workflowContent, "build-and-check");
    const dependencyInstall = block.indexOf("bun install --frozen-lockfile");
    const driftCheck = block.indexOf(
      "bun run --filter @getkibi/cursor check:hook-bundle",
    );
    const packagesBuild = block.search(/\bbun run build\b/);

    expect(dependencyInstall).toBeGreaterThanOrEqual(0);
    expect(driftCheck).toBeGreaterThan(dependencyInstall);
    expect(packagesBuild).toBeGreaterThan(driftCheck);
  });

  test("keeps package packing and smoke-install order canonical", () => {
    const block = extractJobBlock(workflowContent, "build-and-check");
    expect(block).toContain("scripts/pack-packages.ts --slice publishable");
    const artifactOrder = [
      ...block.matchAll(/packages\/([^/]+)\/\*\.tgz/g),
    ].map(([, directory]) => directory);
    // Every publishable package, in catalog (dependency) order: the platform
    // packages precede @getkibi/swipl, which precedes its dependents.
    expect(artifactOrder).toEqual([...PUBLISHABLE_DIRS]);

    const smokeBlock = extractJobBlock(workflowContent, "release-gate");
    const installOrder = [
      "core",
      "swipl",
      "runtime",
      "cli",
      "mcp",
      "opencode",
      "codex",
    ];
    const installIndexes = installOrder.map((directory) =>
      smokeBlock.indexOf(`packages/${directory}/getkibi-`),
    );
    expect(installIndexes.every((index) => index >= 0)).toBe(true);
    expect(installIndexes).toEqual([...installIndexes].sort((a, b) => a - b));
  });

  test("keeps publish-selective auto-detection in canonical package order", () => {
    expect(selectivePublishContent).toContain(
      "bun scripts/package-catalog.ts --print-publishable-tsv",
    );
    expect(selectivePublishContent).toContain(
      "bun scripts/package-catalog.ts --lookup",
    );
  });

  // ── release-gate ────────────────────────────────────────────────────
  test("release-gate: shallow checkout pinned to master", () => {
    const block = extractJobBlock(workflowContent, "release-gate");
    expect(block).toMatch(CHECKOUT_PINNED);
    expect(block).toContain("fetch-depth: 1");
    expect(block).toContain("ref: refs/heads/master");
    expect(block).not.toContain("fetch-depth: 0");
    expect(block).toContain("packages/runtime/getkibi-runtime-*.tgz");
    expect(block).toContain("bun run build:cli-stack");
  });

  // ── publish ─────────────────────────────────────────────────────────
  test("publish: checkout-free, artifact-driven, two-phase staged dist-tag promotion", () => {
    const block = extractJobBlock(workflowContent, "publish");
    expect(block).not.toMatch(CHECKOUT_PINNED);
    expect(block).toContain("Download package tarballs");
    expect(block).toContain(
      'npm publish "$tarball" --provenance --access public --tag staging',
    );
    expect(block).toContain('npm dist-tag add "${pkg_spec}" latest');
    expect(block).toContain('npm dist-tag rm "${pkg_name}" staging');
    expect(block.indexOf("--tag staging")).toBeLessThan(
      block.indexOf("npm dist-tag add"),
    );
    expect(workflowContent).toContain("workflow_dispatch:");
  });

  test("publish: waits until npm serves each version before promoting it", () => {
    const block = extractJobBlock(workflowContent, "publish");
    expect(block).toContain('wait_readable "$pkg_spec"');
    expect(block).toContain("seq 1 120");
    expect(block.indexOf('wait_readable "$pkg_spec"')).toBeLessThan(
      block.indexOf('npm dist-tag add "${pkg_spec}" latest'),
    );
    expect(block).not.toContain("npm deprecate");
  });

  test("legacy-shims: retryable from Run workflow, deprecates only versions npm already serves", () => {
    const block = extractJobBlock(workflowContent, "legacy-shims");
    expect(block).toContain("needs.publish.result == 'success'");
    expect(block).toContain("github.event_name == 'workflow_dispatch'");
    expect(block).toContain("release_action == 'NOOP'");
    expect(block).toContain(
      "bun run scripts/build-legacy-shims.ts --out-dir legacy-shims",
    );
    expect(block).not.toContain("--offline");
    expect(block.indexOf("await waitReadable(")).toBeLessThan(
      block.indexOf("await deprecateVersion(shim, version)"),
    );
    expect(block).toContain("already published, skipping");
    // A relative path without ./ would be read by npm as GitHub user/repo
    // shorthand, so the tarball must be passed as an absolute local path.
    expect(block).toContain(
      'path.resolve("legacy-shims", shim.tarball), "--provenance"',
    );
    expect(block).not.toContain('path.join("legacy-shims"');
    const build = extractJobBlock(workflowContent, "build-and-check");
    expect(build).toContain("--offline");
    for (const job of ["publish-mcp-registry", "create-github-releases"]) {
      expect(extractJobBlock(workflowContent, job)).toContain(
        "github.event_name == 'workflow_dispatch'",
      );
    }
    expect(extractJobBlock(workflowContent, "publish-mcp-registry")).toContain(
      "steps.registry.outputs.listed != 'true'",
    );
  });

  test("legacy-shims: deprecates version by version and keeps going past a failure", () => {
    const block = extractJobBlock(workflowContent, "legacy-shims");
    // A whole-package deprecate is one packument PUT the registry can reject
    // with E422; each version is deprecated on its own instead.
    expect(block).not.toContain(
      '["deprecate", shim.legacyNpmName, shim.deprecationMessage',
    );
    expect(block).toContain('["deprecate", spec, shim.deprecationMessage');
    expect(block).toContain('view(name, "versions", "--json")');
    expect(block).toContain("versions.push(shim.version)");
    // Versions already showing the message are skipped, and the deprecation
    // is still checked to show after each call.
    expect(block).toContain(
      'if (view(spec, "deprecated") === shim.deprecationMessage) return;',
    );
    // A deprecate that fails (the registry answers E422 to one that changes
    // nothing) or whose result npm view has not caught up with is judged by
    // polling the view, never by re-issuing deprecate straight away.
    expect(block).toContain("const showsDeprecation = async");
    expect(block).toContain("poll <= 8");
    expect(block).toContain("await sleep(15000)");
    expect(block).toContain(
      "if (await showsDeprecation(spec, shim.deprecationMessage)) return;",
    );
    const call = block.indexOf('execFileSync("npm", ["deprecate", spec');
    const catchAt = block.indexOf("} catch (error) {", call);
    const poll = block.indexOf("await showsDeprecation(spec", call);
    expect(call).toBeGreaterThan(-1);
    expect(catchAt).toBeGreaterThan(call);
    expect(poll).toBeGreaterThan(catchAt);
    expect(block).not.toContain("throw new Error(`${spec} still shows no deprecation`)");
    expect(block).toContain("still shows no deprecation after 3 attempts");
    // A failing package is collected, the loop continues, and the step fails
    // at the end with the list.
    expect(block).toContain("failures.push(");
    expect(block.indexOf("failures.push(")).toBeLessThan(
      block.indexOf("if (failures.length > 0)"),
    );
    expect(block).toContain("re-run from Run workflow");
  });

  test("publishes MCP Registry metadata only for a successfully released MCP package", () => {
    const block = extractJobBlock(workflowContent, "publish-mcp-registry");

    expect(block).toContain("needs: [check-release, build-and-check, publish]");
    expect(block).toContain(
      "contains(needs.build-and-check.outputs.toPublish, 'mcp=@getkibi/mcp')",
    );
    expect(block).toContain("needs.publish.result == 'success'");
    expect(block).toContain("grep -Fxq 'mcp=@getkibi/mcp'");
    expect(block).toContain("id-token: write");
  });

  describe("published MCP npm metadata verification", () => {
    test("accepts immediately visible metadata without waiting", () => {
      const result = verifyPublishedMetadata(workflowContent, [
        "io.github.Looted/kibi-mcp",
      ]);
      expect(result.status).toBe(0);
      expect(result.attempts).toBe(1);
      expect(result.sleeps).toEqual([]);
    });

    test("waits for npm visibility after publication before accepting metadata", () => {
      const result = verifyPublishedMetadata(workflowContent, [
        "unavailable",
        "unavailable",
        "io.github.Looted/kibi-mcp",
      ]);
      expect(result.status).toBe(0);
      expect(result.attempts).toBe(3);
      expect(result.sleeps).toEqual(["10", "10"]);
      expect(result.arguments).toContain(
        "--registry=https://registry.npmjs.org",
      );
      expect(result.arguments).toContain("--fetch-retries=0");
      expect(result.arguments).toContain("--fetch-timeout=10000");
    });

    test("fails after a bounded wait with the final npm error", () => {
      const result = verifyPublishedMetadata(workflowContent, ["unavailable"]);
      expect(result.status).toBe(1);
      expect(result.attempts).toBe(180);
      expect(result.sleeps).toEqual(Array(179).fill("10"));
      expect(result.output).toContain("npm error E404");
      expect(result.output).toContain("not available after 180 attempts");
    });

    test.each([
      "io.github.someone-else/kibi-mcp",
      "io.github.looted/kibi-mcp",
      "missing",
    ])(
      "fails immediately for visible but incorrect metadata: %s",
      (response) => {
        const result = verifyPublishedMetadata(workflowContent, [
          response,
          "io.github.Looted/kibi-mcp",
        ]);
        expect(result.status).toBe(1);
        expect(result.attempts).toBe(1);
        expect(result.sleeps).toEqual([]);
        expect(result.output).toContain("expected 'io.github.Looted/kibi-mcp'");
      },
    );
  });

  test("packed publish compile does not repeat the emitting E2E typecheck", () => {
    const block = extractJobBlock(workflowContent, "release-gate");
    expect(block).toContain("bun run compile:e2e:packed");
    expect(block).not.toContain("bun run typecheck:e2e:packed");
  });

  // ── create-github-releases ──────────────────────────────────────────
  test("create-github-releases: shallow checkout pinned to master", () => {
    const block = extractJobBlock(workflowContent, "create-github-releases");
    expect(block).toMatch(CHECKOUT_PINNED);
    expect(block).toContain("fetch-depth: 1");
    expect(block).toContain("ref: refs/heads/master");
    expect(block).not.toContain("fetch-depth: 0");
  });

  // ── Negative-case: helper catches regressions ───────────────────────
  describe("negative regression detection", () => {
    test("rejects publish job with checkout re-added", () => {
      const block = extractJobBlock(workflowContent, "publish");
      // Simulate a mutated publish block that re-introduces checkout
      const mutated = block.replace(
        "Download package tarballs",
        `Checkout\n        uses: actions/checkout@${PLACEHOLDER_CHECKOUT_SHA}\n        with:\n          fetch-depth: 1\n      - name: Download package tarballs`,
      );
      expect(mutated).toMatch(CHECKOUT_PINNED);
    });

    test("rejects any job retaining fetch-depth: 0", () => {
      const jobs = [
        "check-release",
        "build-and-check",
        "release-gate",
        "create-github-releases",
      ] as const;
      for (const job of jobs) {
        const block = extractJobBlock(workflowContent, job);
        // Simulate regression: change fetch-depth: 1 → 0
        const mutated = block.replace("fetch-depth: 1", "fetch-depth: 0");
        expect(mutated).toContain("fetch-depth: 0");
        expect(mutated).not.toContain("fetch-depth: 1");
      }
    });
  });
});
