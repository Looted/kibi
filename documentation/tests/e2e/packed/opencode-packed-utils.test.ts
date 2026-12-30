import assert from "node:assert";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { Tarballs } from "./helpers.js";
import {
  parseNpmPackJsonOutput,
  resolveNpmPackFilename,
} from "./npm-pack-json.js";
import { writePackedInstallManifest } from "./packed-install-manifest.js";
import { languagePackDirs } from "./packed-packages.js";

describe("opencode packed utility helpers", () => {
  it("parses npm pack JSON after build output noise", () => {
    const noisyOutput = `[build-tui] dist/tui.js written
[{"lifecycle":"contract verifier"}]
[
  {
    "filename": "kibi-opencode-0.4.1.tgz",
    "version": "0.4.1"
  }
]
`;

    const results = parseNpmPackJsonOutput(noisyOutput);

    assert.deepStrictEqual(results, [
      { filename: "kibi-opencode-0.4.1.tgz", version: "0.4.1" },
    ]);
  });

  it("parses pnpm's single absolute-path pack result", () => {
    const results = parseNpmPackJsonOutput(
      ' {"filename":"/tmp/kibi-pack/kibi-core-0.10.3.tgz","version":"0.10.3"}\n',
    );

    assert.deepStrictEqual(results, [
      {
        filename: "/tmp/kibi-pack/kibi-core-0.10.3.tgz",
        version: "0.10.3",
      },
    ]);
    assert.strictEqual(
      resolveNpmPackFilename("/tmp/kibi-pack", results[0]?.filename ?? ""),
      "/tmp/kibi-pack/kibi-core-0.10.3.tgz",
    );
    assert.strictEqual(
      resolveNpmPackFilename(
        "/tmp/another-destination",
        "kibi-core-0.10.3.tgz",
      ),
      "/tmp/another-destination/kibi-core-0.10.3.tgz",
    );
  });

  it("rejects malformed and traversal pack output", () => {
    assert.throws(() => parseNpmPackJsonOutput('{"version":"0.10.3"}'));
    assert.throws(() =>
      parseNpmPackJsonOutput(
        '[{"filename":"../outside/kibi-core-0.10.3.tgz","version":"0.10.3"}]',
      ),
    );
    assert.throws(() =>
      resolveNpmPackFilename(
        "/tmp/destination",
        "/tmp/outside/kibi-core-0.10.3.tgz",
      ),
    );
    assert.throws(() =>
      resolveNpmPackFilename("/tmp/destination", "../outside.tgz"),
    );
  });

  it("writes deterministic npm and current-pnpm install manifests", () => {
    const prefix = mkdtempSync(join(tmpdir(), "kibi-packed-manifest-test-"));
    const tarballs = {
      core: "/tmp/kibi/core.tgz",
      "agent-core": "/tmp/kibi/agent-core.tgz",
      cli: "/tmp/kibi/cli.tgz",
      runtime: "/tmp/kibi/runtime.tgz",
      mcp: "/tmp/kibi/mcp.tgz",
      opencode: "/tmp/kibi/opencode.tgz",
      codex: "/tmp/kibi/codex.tgz",
      cursor: "C:\\kibi\\cursor.tgz",
      openclaw: "/tmp/kibi/openclaw.tgz",
      pi: "C:\\kibi\\pi.tgz",
      dsh: "/tmp/kibi/dsh.tgz",
      "plugin-sdk": "/tmp/kibi/plugin-sdk.tgz",
      "plugin-builtin": "/tmp/kibi/plugin-builtin.tgz",
      "plugin-jev": "/tmp/kibi/plugin-jev.tgz",
      "plugin-ui": "/tmp/kibi/plugin-ui.tgz",
      "plugin-search-hints": "/tmp/kibi/plugin-search-hints.tgz",
      "plugin-search-rerank": "/tmp/kibi/plugin-search-rerank.tgz",
      "plugin-local-semantic": "/tmp/kibi/plugin-local-semantic.tgz",
      "plugin-onboarding": "/tmp/kibi/plugin-onboarding.tgz",
      "plugin-sql": "/tmp/kibi/plugin-sql.tgz",
      "plugin-treesitter": "/tmp/kibi/plugin-treesitter.tgz",
      ...Object.fromEntries(
        languagePackDirs.map((pack) => [pack, `/tmp/kibi/${pack}.tgz`]),
      ),
      swipl: "/tmp/kibi/swipl.tgz",
    } as Tarballs;
    const packageFiles = {
      "@getkibi/core": `file:${tarballs.core}`,
      "@getkibi/agent-core": `file:${tarballs["agent-core"]}`,
      "@getkibi/cli": `file:${tarballs.cli}`,
      "@getkibi/runtime": `file:${tarballs.runtime}`,
      "@getkibi/mcp": `file:${tarballs.mcp}`,
      "@getkibi/opencode": `file:${tarballs.opencode}`,
      "@getkibi/codex": `file:${tarballs.codex}`,
      "@getkibi/cursor": `file:${tarballs.cursor}`,
      "@getkibi/pi": `file:${tarballs.pi}`,
      "@getkibi/plugin-sdk": `file:${tarballs["plugin-sdk"]}`,
      "@getkibi/plugin-builtin": `file:${tarballs["plugin-builtin"]}`,
      "@getkibi/plugin-search-hints": `file:${tarballs["plugin-search-hints"]}`,
      "@getkibi/plugin-search-rerank": `file:${tarballs["plugin-search-rerank"]}`,
      "@getkibi/swipl": `file:${tarballs.swipl}`,
    };

    try {
      writeFileSync(join(prefix, "pnpm-workspace.yaml"), "stale\n", "utf8");
      writePackedInstallManifest(prefix, tarballs);

      const packageJson = JSON.parse(
        readFileSync(join(prefix, "package.json"), "utf8"),
      ) as Record<string, unknown>;
      assert.deepStrictEqual(packageJson.dependencies, packageFiles);
      assert.strictEqual(packageJson.pnpm, undefined);
      assert.strictEqual(
        readFileSync(join(prefix, "pnpm-workspace.yaml"), "utf8"),
        [
          "overrides:",
          ...Object.entries(packageFiles).map(
            ([packageName, tarballPath]) =>
              `  ${JSON.stringify(packageName)}: ${JSON.stringify(tarballPath)}`,
          ),
          "allowBuilds:",
          "  msgpackr-extract: true",
          "",
        ].join("\n"),
      );
      assert.deepStrictEqual(readdirSync(prefix).sort(), [
        "package.json",
        "pnpm-workspace.yaml",
      ]);

      writePackedInstallManifest(prefix, tarballs, {
        includeCompleteInventory: true,
      });
      const completePackageJson = JSON.parse(
        readFileSync(join(prefix, "package.json"), "utf8"),
      ) as { dependencies: Record<string, string> };
      assert.deepStrictEqual(completePackageJson.dependencies, {
        ...packageFiles,
        "@getkibi/plugin-jev": `file:${tarballs["plugin-jev"]}`,
        "@getkibi/plugin-ui": `file:${tarballs["plugin-ui"]}`,
        "@getkibi/plugin-search-hints": `file:${tarballs["plugin-search-hints"]}`,
        "@getkibi/plugin-search-rerank": `file:${tarballs["plugin-search-rerank"]}`,
        "@getkibi/plugin-local-semantic": `file:${tarballs["plugin-local-semantic"]}`,
        "@getkibi/plugin-onboarding": `file:${tarballs["plugin-onboarding"]}`,
        "@getkibi/plugin-sql": `file:${tarballs["plugin-sql"]}`,
        "@getkibi/plugin-treesitter": `file:${tarballs["plugin-treesitter"]}`,
        "@getkibi/openclaw": `file:${tarballs.openclaw}`,
        "@getkibi/dsh": `file:${tarballs.dsh}`,
        ...Object.fromEntries(
          languagePackDirs.map((pack) => [
            `@getkibi/${pack}`,
            `file:${tarballs[pack]}`,
          ]),
        ),
      });
      assert.equal(
        Object.keys(completePackageJson.dependencies).length,
        21 + languagePackDirs.length,
      );
    } finally {
      rmSync(prefix, { recursive: true, force: true });
    }
  });
});
