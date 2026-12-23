import assert from "node:assert";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { packAll, run } from "./helpers.js";

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

/**
 * Runs scripts/node-runtime-contract-smoke.mjs against freshly packed tarballs
 * under the Node.js that runs this file. The CI matrix job repeats the same
 * script under Node.js 22 and 24 on Linux and Windows.
 */
if (RUN_NODE_TEST_SUITE) {
  describe("E2E: packed runtime under plain Node.js", () => {
    const repoRoot = resolve(
      process.env.KIBI_PROOF_REPO_ROOT?.trim() || process.cwd(),
    );
    const smoke = join(repoRoot, "scripts", "node-runtime-contract-smoke.mjs");
    const major = process.versions.node.split(".")[0] ?? "";
    let artifacts: string;

    before(
      async () => {
        // The smoke script reads the layout a CI checkout has after the
        // tarball download: packages/<dir>/ with package.json and the tarball.
        artifacts = mkdtempSync(join(tmpdir(), "kibi-node-contract-"));
        for (const [name, tarball] of Object.entries(await packAll())) {
          // The platform SWI-Prolog tarball has no package folder here; the
          // smoke installs with --omit=optional and uses the system swipl.
          if (name === "swiplPlatform" || typeof tarball !== "string") continue;
          mkdirSync(join(artifacts, name), { recursive: true });
          copyFileSync(tarball, join(artifacts, name, basename(tarball)));
          copyFileSync(
            join(repoRoot, "packages", name, "package.json"),
            join(artifacts, name, "package.json"),
          );
        }
      },
      { timeout: 600000 },
    );

    after(() => {
      rmSync(artifacts, { recursive: true, force: true });
    });

    const contract = (expectedMajor: string) =>
      run(
        process.execPath,
        [
          smoke,
          "--tarballs",
          artifacts,
          "--repo-root",
          repoRoot,
          "--expect-node-major",
          expectedMajor,
        ],
        {
          cwd: artifacts,
          env: { ...process.env, KIBI_TELEMETRY: "0" },
          timeoutMs: 900000,
        },
      );

    it(
      "serves the packed CLI, engine daemon, MCP server and host hooks",
      { timeout: 900000 },
      async () => {
        const result = await contract(major);
        assert.strictEqual(
          result.exitCode,
          0,
          `${result.stdout}\n${result.stderr}`,
        );
        for (const step of [
          "Kibi Node.js runtime contract passed",
          "- cli upsert",
          "- persistent kibi-engine daemon",
          "- mcp stdio",
          "- node ESM (@getkibi/runtime + @getkibi/opencode)",
          "- host codex (packed)",
          "- host cursor (packed)",
          "- host claude (bundle)",
          "- host zcode (bundle)",
          "- host antigravity (bundle)",
          "- host vibe (bundle)",
        ]) {
          assert.ok(result.stdout.includes(step), `missing: ${step}`);
        }
      },
    );

    it(
      "fails when the running Node.js major is not the expected one",
      { timeout: 120000 },
      async () => {
        const result = await contract(String(Number(major) + 1));
        assert.strictEqual(result.exitCode, 1);
        assert.match(result.stderr, /Expected Node\.js major/);
      },
    );
  });
}
