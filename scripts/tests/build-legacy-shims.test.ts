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
  dataSubpaths,
  declarationFileFor,
  deprecationMessageFor,
  fetchLegacyReleases,
  forwarderDeclarationSource,
  forwarderModuleSource,
  javascriptEntries,
  javascriptSubpaths,
  MIGRATION_GUIDE_URL,
  prefetchLegacyReleases,
  replacementCommands,
  shimReadme,
  shimVersionFor,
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
    expect(result.manifest.main).toBe("./dist/cli.js");
    expect(result.manifest.types).toBe("./dist/cli.d.ts");
    expect(result.manifest.exports).toEqual({
      ".": { types: "./dist/cli.d.ts", default: "./dist/cli.js" },
      "./prolog": {
        types: "./dist/public/prolog/index.d.ts",
        default: "./dist/public/prolog/index.js",
      },
      "./bin/kibi": "./bin-kibi.mjs",
      "./package.json": "./package.json",
    });
    expect(result.manifest.files).toEqual([
      "README.md",
      "dist/cli.js",
      "dist/cli.d.ts",
      "dist/public/prolog/index.js",
      "dist/public/prolog/index.d.ts",
      "bin-kibi.mjs",
    ]);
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

  test("javascriptEntries keeps each module's own path and declarations", () => {
    expect(
      javascriptEntries({
        name: "a",
        version: "1.0.0",
        main: "dist/index.js",
        types: "./dist/index.d.ts",
      }),
    ).toEqual([{ subpath: ".", file: "dist/index.js", types: "./dist/index.d.ts" }]);
    expect(
      javascriptEntries({
        name: "a",
        version: "1.0.0",
        types: "./root.d.ts",
        exports: { ".": "./main.mjs", "./x": "./x.cjs", "./y": { import: "./y.js", types: 3 } },
      }),
    ).toEqual([
      { subpath: ".", file: "main.mjs", types: "./root.d.ts" },
      { subpath: "./x", file: "x.cjs", types: null },
      { subpath: "./y", file: "y.js", types: null },
    ]);
    expect(
      javascriptEntries({
        name: "a",
        version: "1.0.0",
        types: "./root.d.ts",
        exports: { import: "./dist/index.js" },
      }),
    ).toEqual([{ subpath: ".", file: "dist/index.js", types: "./root.d.ts" }]);
    expect(
      javascriptEntries({ name: "a", version: "1.0.0", exports: { types: "./a.d.ts" } }),
    ).toEqual([]);
    expect(() =>
      javascriptEntries({ name: "a", version: "1.0.0", exports: { ".": "../out.js" } }),
    ).toThrow("escapes the package");
    expect(() =>
      javascriptEntries({ name: "a", version: "1.0.0", main: "/abs.js" }),
    ).toThrow("escapes the package");
  });

  test("dataSubpaths lists JSON data exports, not package.json or code", () => {
    expect(dataSubpaths({ name: "a", version: "1.0.0" })).toEqual([]);
    expect(
      dataSubpaths({
        name: "a",
        version: "1.0.0",
        exports: {
          ".": "./index.js",
          "./catalog.json": "./catalog.json",
          "./package.json": "./package.json",
          "./cond.json": { default: "./c.json" },
          import: "./x.json",
        },
      }),
    ).toEqual([["./catalog.json", "catalog.json"]]);
  });

  test("declarations forward named exports and type the default from the forwarded module", () => {
    expect(declarationFileFor("dist/a.js")).toBe("dist/a.d.ts");
    expect(declarationFileFor("dist/a.mjs")).toBe("dist/a.d.mts");
    expect(declarationFileFor("dist/a.cjs")).toBe("dist/a.d.cts");
    expect(forwarderDeclarationSource("@getkibi/x")).toBe(
      'export * from "@getkibi/x";\ndeclare const forwardedDefault: typeof import("@getkibi/x") extends { default: infer D } ? D : never;\nexport default forwardedDefault;\n',
    );
  });

  test("forwarded declarations typecheck for a module with and without a default export", () => {
    const project = mkdtempSync(join(tmpdir(), "kibi-legacy-shims-types-"));
    try {
      const nodeModules = join(project, "node_modules");
      installScoped(
        nodeModules,
        "@getkibi/with-default",
        {
          "index.js": "export default 1; export const named = 2;\n",
          "index.d.ts": "declare const p: { id: string };\nexport default p;\nexport declare const named: number;\n",
        },
        { exports: { ".": { types: "./index.d.ts", default: "./index.js" } } },
      );
      installScoped(
        nodeModules,
        "@getkibi/no-default",
        {
          "index.js": "export const named = 2;\n",
          "index.d.ts": "export declare const named: number;\n",
        },
        { exports: { ".": { types: "./index.d.ts", default: "./index.js" } } },
      );
      for (const [legacy, scoped] of [
        ["kibi-with-default", "@getkibi/with-default"],
        ["kibi-no-default", "@getkibi/no-default"],
      ] as const) {
        installScoped(
          nodeModules,
          legacy,
          {
            "index.js": forwarderModuleSource(scoped),
            "index.d.ts": forwarderDeclarationSource(scoped),
          },
          { exports: { ".": { types: "./index.d.ts", default: "./index.js" } } },
        );
      }
      writeFileSync(
        join(project, "probe.ts"),
        "import p, { named } from 'kibi-with-default';\nimport { named as other } from 'kibi-no-default';\nconst id: string = p.id;\nconst sum: number = named + other;\nexport { id, sum };\n",
      );
      writeFileSync(
        join(project, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            strict: true,
            noEmit: true,
            module: "nodenext",
            moduleResolution: "nodenext",
            skipLibCheck: false,
          },
          files: ["probe.ts"],
        }),
      );
      writeFileSync(join(project, "package.json"), JSON.stringify({ type: "module" }));
      execFileSync(
        process.execPath.endsWith("bun") ? "node" : process.execPath,
        [join(REPO_ROOT, "node_modules/typescript/bin/tsc"), "-p", project],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      );
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });

  test("shim versions stay inside the caret range of the last unscoped release", () => {
    // A major step on @getkibi: the shim takes the next minor of the old line.
    expect(
      shimVersionFor("@getkibi/plugin-treesitter", "6.0.0", [
        { version: "4.2.0" },
        { version: "5.0.0" },
        { version: "6.0.0-rc.1" },
        { version: "junk" },
      ]),
    ).toBe("5.1.0");
    // 0.x: the caret range is the minor, so the patch moves.
    expect(
      shimVersionFor("@getkibi/plugin-ui", "1.0.0", [{ version: "0.1.5" }]),
    ).toBe("0.1.6");
    // In range and newer: the shim keeps the @getkibi version.
    expect(
      shimVersionFor("@getkibi/cli", "2.47.0", [{ version: "2.46.1" }]),
    ).toBe("2.47.0");
    // Not newer than the last release: bump inside its range.
    expect(
      shimVersionFor("@getkibi/x", "2.0.0", [{ version: "2.0.0" }]),
    ).toBe("2.1.0");
    // A release already forwarding to this version is reused.
    expect(
      shimVersionFor("@getkibi/plugin-treesitter", "6.0.0", [
        { version: "5.0.0" },
        { version: "5.1.0", dependencies: { "@getkibi/plugin-treesitter": "6.0.0" } },
      ]),
    ).toBe("5.1.0");
    // Never published unscoped: the @getkibi version.
    expect(shimVersionFor("@getkibi/x", "1.0.0", [])).toBe("1.0.0");
  });

  test("fetchLegacyReleases reads the packument, treats 404 as none, and fails on other errors", async () => {
    const calls: string[] = [];
    const ok = (async (url: string) => {
      calls.push(url);
      return new Response(
        JSON.stringify({
          versions: {
            "1.0.0": {},
            "1.1.0": { dependencies: { "@getkibi/x": "2.0.0" } },
          },
        }),
      );
    }) as unknown as typeof fetch;
    expect(await fetchLegacyReleases("kibi-x", ok)).toEqual([
      { version: "1.0.0" },
      { version: "1.1.0", dependencies: { "@getkibi/x": "2.0.0" } },
    ]);
    expect(calls).toEqual(["https://registry.npmjs.org/kibi-x"]);
    const empty = (async () => new Response("{}")) as unknown as typeof fetch;
    expect(await fetchLegacyReleases("kibi-x", empty)).toEqual([]);
    const missing = (async () =>
      new Response("", { status: 404 })) as unknown as typeof fetch;
    expect(await fetchLegacyReleases("kibi-x", missing)).toEqual([]);
    const down = (async () =>
      new Response("", { status: 503 })) as unknown as typeof fetch;
    await expect(fetchLegacyReleases("kibi-x", down)).rejects.toThrow(
      "npm registry answered 503 for kibi-x",
    );
    const lookup = await prefetchLegacyReleases(ok);
    expect(lookup("kibi-cli")).toHaveLength(2);
    expect(lookup("not-a-kibi-package")).toEqual([]);
  });

  test("the shim README and notice give the commands that replace it", () => {
    expect(replacementCommands("kibi-cli", "@getkibi/cli")).toEqual({
      project: "npm uninstall kibi-cli && npm install --save-dev @getkibi/cli",
      global: "npm uninstall -g kibi-cli && npm install -g @getkibi/cli",
    });
    const readme = shimReadme("kibi-cli", "@getkibi/cli");
    expect(readme).toContain("npm uninstall kibi-cli && npm install --save-dev @getkibi/cli");
    expect(readme).toContain("npm uninstall -g kibi-cli && npm install -g @getkibi/cli");
    expect(readme).toContain(MIGRATION_GUIDE_URL);
  });

  test("buildAllLegacyShims covers the 31 previously published names and publishes only packages with code", () => {
    const outDir = mkdtempSync(join(tmpdir(), "kibi-legacy-shims-test-"));
    try {
      const shims = buildAllLegacyShims({
        repoRoot: REPO_ROOT,
        outDir,
        pack: false,
        legacyReleases: (name) =>
          name === "kibi-plugin-treesitter" ? [{ version: "5.0.0" }] : [],
      });

      expect(shims.length).toBe(31);
      const treesitter = shims.find((s) => s.legacyNpmName === "kibi-plugin-treesitter");
      expect(treesitter?.version).toBe("5.1.0");
      const treesitterManifest = JSON.parse(
        readFileSync(join(outDir, "kibi-plugin-treesitter", "package.json"), "utf8"),
      );
      expect(treesitterManifest.version).toBe("5.1.0");
      expect(treesitterManifest.dependencies).toEqual({
        "@getkibi/plugin-treesitter": treesitter?.scopedVersion,
      });
      // Data exports ship as copies; declarations forward the types.
      expect(existsSync(join(outDir, "kibi-plugin-treesitter", "catalog.json"))).toBe(true);
      expect(
        readFileSync(join(outDir, "kibi-plugin-treesitter", "dist", "index.d.ts"), "utf8"),
      ).toContain('export * from "@getkibi/plugin-treesitter";');
      // The documented file-path import of the OpenCode plugin still resolves.
      expect(existsSync(join(outDir, "kibi-opencode", "dist", "index.js"))).toBe(true);
      expect(existsSync(join(outDir, "kibi-opencode", "dist", "tui.js"))).toBe(true);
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
