import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  buildAllLegacyShims,
  buildLegacyShimPackageJson,
  deprecationMessageFor,
  forwarderModuleSource,
  javascriptSubpaths,
  MIGRATION_GUIDE_URL,
} from "../build-legacy-shims";

const REPO_ROOT = resolve(import.meta.dir, "../..");

/** A fake scoped package whose exports map, like the real one, hides ./package.json. */
function installScoped(
  nodeModules: string,
  name: string,
  files: Record<string, string>,
  manifest: Record<string, unknown>,
): void {
  const root = join(nodeModules, ...name.split("/"));
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name, type: "module", ...manifest }),
  );
}

describe("build-legacy-shims", () => {
  test("deprecationMessageFor names both packages and the migration guide", () => {
    expect(deprecationMessageFor("kibi-cli", "@getkibi/cli")).toBe(
      `Package 'kibi-cli' has moved to '@getkibi/cli'. Replace 'kibi-cli' with '@getkibi/cli': ${MIGRATION_GUIDE_URL}`,
    );
  });

  test("buildLegacyShimPackageJson forwards bins, subpaths, exact dependency, and provenance metadata", () => {
    const result = buildLegacyShimPackageJson(
      {
        name: "@getkibi/cli",
        version: "2.47.0",
        main: "./dist/cli.js",
        exports: {
          ".": { types: "./dist/cli.d.ts", default: "./dist/cli.js" },
          "./bin/kibi": "./bin/kibi",
          "./prolog": {
            types: "./dist/public/prolog/index.d.ts",
            default: "./dist/public/prolog/index.js",
          },
        },
        bin: { kibi: "bin/kibi" },
        repository: {
          type: "git",
          url: "https://github.com/Looted/kibi.git",
          directory: "packages/cli",
        },
        license: "AGPL-3.0-or-later",
      },
      "kibi-cli",
    );

    expect(result.bins).toEqual(["kibi"]);
    expect(result.hasJsEntry).toBe(true);
    expect(result.subpaths).toEqual([".", "./prolog"]);
    expect(result.manifest.name).toBe("kibi-cli");
    expect(result.manifest.version).toBe("2.47.0");
    expect(result.manifest.dependencies).toEqual({ "@getkibi/cli": "2.47.0" });
    expect(result.manifest.bin).toEqual({ kibi: "./bin-kibi.mjs" });
    expect(result.manifest.exports).toEqual({
      ".": "./index.js",
      "./prolog": "./subpaths/prolog.js",
      "./bin/kibi": "./bin-kibi.mjs",
      "./package.json": "./package.json",
    });
    expect(result.manifest.publishConfig).toEqual({ access: "public" });
    expect(result.manifest.repository).toEqual({
      type: "git",
      url: "https://github.com/Looted/kibi.git",
      directory: "packages/cli",
    });
  });

  test("javascriptSubpaths reads main, string exports and condition maps, and skips data", () => {
    expect(
      javascriptSubpaths({ name: "a", version: "1.0.0", main: "./src/kb.pl" }),
    ).toEqual([]);
    expect(javascriptSubpaths({ name: "a", version: "1.0.0" })).toEqual([]);
    expect(
      javascriptSubpaths({
        name: "a",
        version: "1.0.0",
        exports: "./dist/server.js",
      }),
    ).toEqual(["."]);
    expect(
      javascriptSubpaths({
        name: "a",
        version: "1.0.0",
        exports: { import: "./dist/index.js", types: "./dist/index.d.ts" },
      }),
    ).toEqual(["."]);
    expect(
      javascriptSubpaths({
        name: "a",
        version: "1.0.0",
        exports: {
          ".": "./index.js",
          "./catalog.json": "./catalog.json",
          "./package.json": "./package.json",
          "./x/*": "./x/*.js",
        },
      }),
    ).toEqual(["."]);
  });

  test("buildAllLegacyShims covers the 31 previously published names and publishes only packages with code", () => {
    const outDir = mkdtempSync(join(tmpdir(), "kibi-legacy-shims-test-"));
    try {
      const shims = buildAllLegacyShims({
        repoRoot: REPO_ROOT,
        outDir,
        pack: false,
      });

      expect(shims.length).toBe(31);
      expect(shims.some((s) => s.dir === "swipl-win32-x64")).toBe(false);
      const published = shims.filter((s) => s.publish).map((s) => s.legacyNpmName);
      expect(published).toContain("kibi-cli");
      expect(published).toContain("kibi-mcp");
      expect(published).toContain("kibi-opencode");
      expect(published).toContain("kibi-swipl");
      const deprecatedOnly = shims.filter((s) => !s.publish);
      expect(deprecatedOnly.map((s) => s.legacyNpmName).sort()).toEqual(
        [
          "kibi-core",
          ...shims
            .map((s) => s.legacyNpmName)
            .filter(
              (name) =>
                name.startsWith("kibi-lang-") ||
                /^kibi-swipl-.+-/.test(name),
            ),
        ].sort(),
      );
      for (const shim of deprecatedOnly) {
        expect(shim.tarball).toBeNull();
        expect(existsSync(join(outDir, shim.legacyNpmName))).toBe(false);
      }
      expect(existsSync(join(outDir, "shims.json"))).toBe(true);

      const mcpBin = readFileSync(
        join(outDir, "kibi-mcp", "bin-kibi-mcp.mjs"),
        "utf8",
      );
      expect(mcpBin).toContain("process.stderr.write");
      expect(mcpBin).not.toContain("process.stdout");
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  test("the kibi-mcp and kibi bins run the scoped package's bin though it does not export package.json", () => {
    const outDir = mkdtempSync(join(tmpdir(), "kibi-legacy-shims-run-"));
    const project = mkdtempSync(join(tmpdir(), "kibi-legacy-shims-project-"));
    try {
      buildAllLegacyShims({ repoRoot: REPO_ROOT, outDir, pack: false });
      const nodeModules = join(project, "node_modules");
      for (const [legacy, scoped, bin, entry] of [
        ["kibi-mcp", "@getkibi/mcp", "kibi-mcp", "./dist/server.js"],
        ["kibi-cli", "@getkibi/cli", "kibi", "./dist/cli.js"],
      ] as const) {
        installScoped(
          nodeModules,
          scoped,
          {
            [`bin/${bin}`]: `process.stdout.write(${JSON.stringify(`${scoped} ran`)} + " " + process.argv.slice(2).join(","));\n`,
            [entry.slice(2)]: "export const value = 1;\n",
          },
          { bin: { [bin]: `bin/${bin}` }, exports: { ".": entry } },
        );
        cpSync(join(outDir, legacy), join(nodeModules, legacy), {
          recursive: true,
        });
        const run = (env: NodeJS.ProcessEnv) =>
          execFileSync(
            process.execPath.endsWith("bun") ? "node" : process.execPath,
            [join(nodeModules, legacy, `bin-${bin}.mjs`), "--version"],
            { cwd: project, env: { ...process.env, ...env }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
          );
        expect(run({ KIBI_SILENCE_MIGRATION_NOTICE: "1" })).toBe(
          `${scoped} ran --version`,
        );
      }
      // Earlier releases wrote this resolution into projects' prepare
      // scripts; through the shim it still finds a bin that runs the CLI.
      const resolved = execFileSync(
        process.execPath.endsWith("bun") ? "node" : process.execPath,
        [
          "-e",
          "const b=require.resolve('kibi-cli/bin/kibi');process.stdout.write(require('child_process').execFileSync(process.execPath,[b,'hooks','install','--quiet'],{encoding:'utf8'}))",
        ],
        {
          cwd: project,
          env: { ...process.env, KIBI_SILENCE_MIGRATION_NOTICE: "1" },
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
      expect(resolved).toBe("@getkibi/cli ran hooks,install,--quiet");
    } finally {
      rmSync(outDir, { recursive: true, force: true });
      rmSync(project, { recursive: true, force: true });
    }
  });

  test("forwarded modules keep the default export and named exports", () => {
    const project = mkdtempSync(join(tmpdir(), "kibi-legacy-shims-default-"));
    try {
      const nodeModules = join(project, "node_modules");
      installScoped(
        nodeModules,
        "@getkibi/opencode",
        { "dist/index.js": "export default { id: 'kibi' };\nexport const named = 2;\n" },
        { exports: { ".": "./dist/index.js" } },
      );
      installScoped(
        nodeModules,
        "kibi-opencode",
        { "index.js": forwarderModuleSource("@getkibi/opencode") },
        { exports: { ".": "./index.js" } },
      );
      const probe = join(project, "probe.mjs");
      writeFileSync(
        probe,
        "import plugin, { named } from 'kibi-opencode';\nprocess.stdout.write(JSON.stringify({ plugin, named }));\n",
      );
      const output = execFileSync("node", [probe], {
        cwd: project,
        encoding: "utf8",
      });
      expect(JSON.parse(output)).toEqual({ plugin: { id: "kibi" }, named: 2 });
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });
});
