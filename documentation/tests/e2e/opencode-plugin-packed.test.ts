// Packed e2e test for npm package loading
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, it } from "node:test";

const REPO_ROOT = resolve(process.cwd());

const RUN_NODE_TEST_SUITE =
  typeof (globalThis as { Bun?: unknown }).Bun === "undefined";

function packWorkspacePackage(packageDir: string, packDest: string): string {
  mkdirSync(packDest, { recursive: true });
  execFileSync("npm", ["pack", "--pack-destination", packDest], {
    cwd: packageDir,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
  const tarball = readdirSync(packDest).find((entry) => entry.endsWith(".tgz"));
  assert.ok(tarball, `npm pack produced no .tgz in ${packDest}`);
  return join(packDest, tarball);
}

if (RUN_NODE_TEST_SUITE) {
  describe("opencode-plugin-packed", { timeout: 180000 }, () => {
    let tmpDir: string;
    let installDir: string;

    before(
      async () => {
        tmpDir = mkdtempSync(join(tmpdir(), "kibi-packed-"));
        installDir = join(tmpDir, "install");
        mkdirSync(installDir, { recursive: true });

        // Pack local @getkibi/agent-core and @getkibi/opencode into tmpDir so
        // npm install resolves workspace siblings hermetically without registry I/O.
        const agentCoreTgz = packWorkspacePackage(
          join(REPO_ROOT, "packages/agent-core"),
          join(tmpDir, "pack-agent-core"),
        );
        const packedTarballPath = packWorkspacePackage(
          join(REPO_ROOT, "packages/opencode"),
          join(tmpDir, "pack-opencode"),
        );

        writeFileSync(
          join(installDir, "package.json"),
          `${JSON.stringify(
            {
              name: "opencode-packed-consumer",
              version: "1.0.0",
              private: true,
              overrides: {
                "@getkibi/agent-core": `file:${agentCoreTgz}`,
              },
            },
            null,
            2,
          )}\n`,
        );

        // Install tarball into isolated prefix
        execFileSync("npm", ["install", "--save-dev", packedTarballPath], {
          cwd: installDir,
          env: {
            ...process.env,
            npm_config_cache: join(tmpDir, "npm-cache"),
            npm_config_audit: "false",
            npm_config_fund: "false",
            npm_config_update_notifier: "false",
          },
          stdio: ["pipe", "pipe", "pipe"],
        });
      },
      { timeout: 120000 },
    );

    after(async () => {
      rmSync(tmpDir, { recursive: true, force: true });
    });

    it(
      "plugin root exports only loader-safe plugin function",
      { timeout: 30000 },
      async () => {
        const distIndex = join(
          installDir,
          "node_modules/@getkibi/opencode/dist/index.js",
        );
        assert.ok(
          existsSync(distIndex),
          `dist/index.js not found at ${distIndex}`,
        );
        const pkg = await import(distIndex);
        assert.ok(pkg.default !== undefined, "must have default export");

        // Verify no runtime helpers are exported from root (loader-safety check)
        const exportNames = Object.keys(pkg);
        for (const name of exportNames) {
          if (name === "default") continue;

          const value = pkg[name];
          if (typeof value === "function") {
            // Any function export from root would be called by OpenCode's loader
            assert.fail(
              `Root export "${name}" is a function and would be invoked by OpenCode loader`,
            );
          }
        }
      },
    );

    it(
      "helpers accessible via subpath exports",
      { timeout: 30000 },
      async () => {
        const configModule = await import(
          join(installDir, "node_modules/@getkibi/opencode/dist/config.js")
        );
        const promptModule = await import(
          join(installDir, "node_modules/@getkibi/opencode/dist/prompt.js")
        );
        const schedulerModule = await import(
          join(installDir, "node_modules/@getkibi/opencode/dist/scheduler.js")
        );
        const fileFilterModule = await import(
          join(installDir, "node_modules/@getkibi/opencode/dist/file-filter.js")
        );

        // Verify helper functions are accessible via subpaths
        assert.ok(typeof configModule.isPluginEnabled === "function");
        assert.ok(typeof promptModule.injectPrompt === "function");
        assert.ok(typeof schedulerModule.createSyncScheduler === "function");
        assert.ok(typeof fileFilterModule.shouldHandleFile === "function");
      },
    );
  });
}
