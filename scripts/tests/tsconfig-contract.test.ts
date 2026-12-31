import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";

const ROOT = path.resolve(import.meta.dir, "..", "..");
const TSC = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");

interface TsConfigJson {
  extends?: string;
  files?: string[];
  include?: string[];
  exclude?: string[];
  compilerOptions?: Record<string, unknown>;
  references?: Array<{ path: string }>;
}

function readJson<T>(absPath: string): T {
  return JSON.parse(readFileSync(absPath, "utf8")) as T;
}

function listAllTsConfigs(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === "dist" ||
      entry.name === "fixtures" ||
      entry.name.startsWith(".")
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listAllTsConfigs(full, acc);
    } else if (/^tsconfig(\..+)?\.json$/.test(entry.name)) {
      acc.push(path.relative(ROOT, full).replaceAll("\\", "/"));
    }
  }
  return acc.sort();
}

function resolveTsConfigPath(fromDir: string, refPath: string): string {
  const target = path.resolve(fromDir, refPath);
  if (target.endsWith(".json")) {
    return path.relative(ROOT, target).replaceAll("\\", "/");
  }
  return path
    .relative(ROOT, path.join(target, "tsconfig.json"))
    .replaceAll("\\", "/");
}

function parseTsConfig(relConfig: string): ts.ParsedCommandLine {
  const parsed = ts.getParsedCommandLineOfConfigFile(
    path.join(ROOT, relConfig),
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  );
  if (!parsed) throw new Error(`cannot parse ${relConfig}`);
  return parsed;
}

/** Type packages a config or its root files name that TypeScript cannot find. */
function unresolvedTypeReferences(relConfig: string): string[] {
  const { options, fileNames } = parseTsConfig(relConfig);
  const inferred = path.join(
    ROOT,
    path.dirname(relConfig),
    "__inferred type names__.ts",
  );
  const wanted: Array<[string, string]> = (options.types ?? []).map((name) => [
    name,
    inferred,
  ]);
  for (const file of fileNames) {
    if (!/\.[cm]?[jt]sx?$/.test(file)) continue;
    const info = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
    for (const ref of info.typeReferenceDirectives) {
      wanted.push([ref.fileName, file]);
    }
  }
  return wanted
    .filter(
      ([name, from]) =>
        !ts.resolveTypeReferenceDirective(name, from, options, ts.sys)
          .resolvedTypeReferenceDirective,
    )
    .map(
      ([name, from]) =>
        `${relConfig}: ${name} from ${path.relative(ROOT, from)}`,
    );
}

function listSources(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) listSources(full, acc);
    else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      acc.push(full);
    }
  }
  return acc;
}

function extendsBase(relConfig: string, seen = new Set<string>()): boolean {
  if (relConfig === "tsconfig.base.json") return true;
  if (seen.has(relConfig)) return false;
  seen.add(relConfig);
  const abs = path.join(ROOT, relConfig);
  const cfg = readJson<TsConfigJson>(abs);
  if (typeof cfg.extends !== "string") return false;
  const parentRel = resolveTsConfigPath(path.dirname(abs), cfg.extends);
  return extendsBase(parentRel, seen);
}

describe("repository tsconfig strictness and project-references contract", () => {
  const basePath = path.join(ROOT, "tsconfig.base.json");
  const base = readJson<TsConfigJson>(basePath);
  const allConfigs = listAllTsConfigs(ROOT);

  test("tsconfig.base.json enables the full strict compiler option baseline", () => {
    const opts = base.compilerOptions ?? {};
    for (const flag of [
      "strict",
      "noUncheckedIndexedAccess",
      "exactOptionalPropertyTypes",
      "noImplicitReturns",
      "noFallthroughCasesInSwitch",
      "noImplicitOverride",
      "noPropertyAccessFromIndexSignature",
      "verbatimModuleSyntax",
      "declaration",
      "forceConsistentCasingInFileNames",
    ]) {
      expect(opts[flag], `tsconfig.base.json#${flag}`).toBe(true);
    }
    // Published tarballs carry no src/, so declaration maps would dangle.
    expect(opts.declarationMap).toBe(false);
  });

  test("every tsconfig extends tsconfig.base.json and avoids over-broad test excludes or noImplicitAny:false", () => {
    expect(allConfigs.length).toBeGreaterThanOrEqual(35);
    for (const rel of allConfigs) {
      expect(extendsBase(rel), `${rel} must extend tsconfig.base.json`).toBe(
        true,
      );
      const cfg = readJson<TsConfigJson>(path.join(ROOT, rel));
      const opts = cfg.compilerOptions ?? {};
      for (const unweakened of [
        "strict",
        "noImplicitAny",
        "noImplicitReturns",
        "noFallthroughCasesInSwitch",
        "verbatimModuleSyntax",
      ]) {
        expect(opts[unweakened], `${rel}#${unweakened}`).not.toBe(false);
      }
      for (const pattern of cfg.exclude ?? []) {
        expect(pattern, `${rel} exclude pattern`).not.toBe("src/**/*test*");
      }
    }
  });

  test("packages/vibe/tsconfig.json enforces strict noImplicitAny, noUncheckedIndexedAccess, and exactOptionalPropertyTypes", () => {
    const vibe = readJson<TsConfigJson>(
      path.join(ROOT, "packages/vibe/tsconfig.json"),
    );
    const opts = vibe.compilerOptions ?? {};
    expect(opts.noImplicitAny).toBeUndefined();
    expect(opts.noUncheckedIndexedAccess).toBeUndefined();
    expect(opts.exactOptionalPropertyTypes).toBeUndefined();
    expect(opts.composite).toBe(true);
  });

  test("workspace package tsconfigs are composite and root tsconfig.json#references reaches all project configs for tsc -b", () => {
    const pkgConfigs = allConfigs.filter((rel) =>
      /^packages\/[^/]+\/tsconfig(\.[^/]+)?\.json$/.test(rel),
    );
    expect(pkgConfigs.length).toBe(25);
    for (const rel of pkgConfigs) {
      const cfg = readJson<TsConfigJson>(path.join(ROOT, rel));
      expect(cfg.compilerOptions?.composite, `${rel}#composite`).toBe(true);
    }

    const rootTsConfig = readJson<TsConfigJson>(
      path.join(ROOT, "tsconfig.json"),
    );
    expect(rootTsConfig.files).toEqual([]);
    const reachable = new Set<string>(["tsconfig.base.json", "tsconfig.json"]);
    const queue = ["tsconfig.json"];
    for (const current of queue) {
      const abs = path.join(ROOT, current);
      const cfg = readJson<TsConfigJson>(abs);
      for (const ref of cfg.references ?? []) {
        const next = resolveTsConfigPath(path.dirname(abs), ref.path);
        if (!reachable.has(next)) {
          reachable.add(next);
          queue.push(next);
        }
      }
    }
    expect([...reachable].sort()).toEqual(allConfigs);

    const rootPkg = readJson<{ scripts: Record<string, string> }>(
      path.join(ROOT, "package.json"),
    );
    expect(rootPkg.scripts.typecheck).toBe("tsc -b");

    const scriptsCfg = readJson<TsConfigJson>(
      path.join(ROOT, "tsconfig.scripts.json"),
    );
    expect(scriptsCfg.include).toContain("scripts/tests/*.ts");

    const pluginTestsCfg = readJson<TsConfigJson>(
      path.join(ROOT, "tsconfig.plugin-tests.json"),
    );
    expect(pluginTestsCfg.include).toContain("packages/runtime/tests/**/*.ts");
    expect(pluginTestsCfg.include).toContain(
      "packages/plugin-sdk/tests/**/*.ts",
    );
    expect(pluginTestsCfg.include).toContain(
      "packages/plugin-treesitter/tests/**/*.ts",
    );

    const vibeCfg = readJson<TsConfigJson>(
      path.join(ROOT, "packages/vibe/tsconfig.json"),
    );
    expect(vibeCfg.include).toContain("tests/**/*.ts");
  });

  test("vibe and plugin-treesitter test suites are authored as strict .test.ts files with zero untyped .test.js or .test.mjs leftovers", () => {
    for (const relDir of [
      "packages/vibe/tests",
      "packages/plugin-treesitter/tests",
    ]) {
      const files = readdirSync(path.join(ROOT, relDir)).filter((name) =>
        /\.test\./.test(name),
      );
      expect(files.length, `${relDir} test count`).toBeGreaterThan(0);
      for (const file of files) {
        expect(
          file.endsWith(".test.ts"),
          `${relDir}/${file} must use .test.ts`,
        ).toBe(true);
      }
    }
  });

  test("a clean install resolves every type package and tsc -b accepts the project graph", () => {
    expect(allConfigs.flatMap(unresolvedTypeReferences)).toEqual([]);
    // --dry reads the whole reference graph (missing or circular references
    // fail here) but type-checks nothing; the resolution above covers that.
    const dry = spawnSync(process.execPath, [TSC, "-b", "--dry"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    expect(`${dry.status} ${dry.stdout}${dry.stderr}`).toStartWith("0 ");
  }, 60_000);

  test("emitting projects keep their build info with their output and out of tarballs", () => {
    const emitting = allConfigs.filter((rel) => {
      const { options } = parseTsConfig(rel);
      return rel !== "tsconfig.base.json" && options.outDir && !options.noEmit;
    });
    expect(emitting.length).toBeGreaterThanOrEqual(19);
    for (const rel of emitting) {
      const { options } = parseTsConfig(rel);
      const outDir = options.outDir as string;
      // Unset, tsc puts it at outDir + the config's path relative to rootDir,
      // which is inside outDir only when rootDir is the config's own folder.
      // That default also follows an --outDir given on the command line.
      if (options.tsBuildInfoFile === undefined) {
        expect(path.resolve(options.rootDir as string), `${rel} rootDir`).toBe(
          path.join(ROOT, path.dirname(rel)),
        );
      } else {
        const buildInfo = path.relative(outDir, options.tsBuildInfoFile);
        expect(buildInfo.startsWith(".."), `${rel} build info`).toBe(false);
      }

      const pkgPath = path.join(ROOT, path.dirname(rel), "package.json");
      if (!existsSync(pkgPath)) continue;
      const files = readJson<{ files?: string[] }>(pkgPath).files ?? [];
      if (files.includes("dist")) {
        expect(files, `${rel} tarball`).toContain("!dist/**/*.tsbuildinfo");
      }
    }
  });

  // `bun run typecheck` is `tsc -b`, which emits. TypeScript refuses --noEmit
  // on referenced projects, so no file a build script writes over may also be
  // one of tsc's outputs, or a type check would replace the built file.
  test("type checking emits nothing that a build step writes over", () => {
    const relative = (file: string) =>
      path.relative(ROOT, file).replaceAll("\\", "/");
    const emitted = allConfigs.flatMap((rel) => {
      if (rel === "tsconfig.base.json") return [];
      const parsed = parseTsConfig(rel);
      if (parsed.options.noEmit) return [];
      return parsed.fileNames
        .filter((file) => !file.endsWith(".d.mts") && !file.endsWith(".d.ts"))
        .flatMap((file) => ts.getOutputFileNames(parsed, file, false))
        .map(relative);
    });
    expect(emitted).toContain("packages/runtime/dist/index.d.ts");

    const overwritten: string[] = [];
    for (const name of readdirSync(path.join(ROOT, "packages"))) {
      const dir = path.join(ROOT, "packages", name);
      const manifest = path.join(dir, "package.json");
      if (!existsSync(manifest)) continue;
      const build =
        readJson<{ scripts?: Record<string, string> }>(manifest).scripts
          ?.build ?? "";
      for (const match of build.matchAll(
        /(?:--outfile |(?:cpSync|copyFileSync)\('[^']+',')(dist\/[^\s']+)/g,
      )) {
        overwritten.push(relative(path.join(dir, match[1] as string)));
      }
    }
    // Written by opencode's build scripts rather than named in package.json.
    overwritten.push(
      "packages/opencode/dist/tui.js",
      "packages/opencode/dist/version-metadata.json",
    );
    expect(overwritten).toContain("packages/runtime/dist/index.js");
    expect(overwritten).toContain("packages/cli/dist/public/skills");

    expect(
      emitted.filter((file) =>
        overwritten.some((to) => file === to || file.startsWith(`${to}/`)),
      ),
    ).toEqual([]);
  }, 60_000);

  test("the Vibe plugin's test suites are part of the type check", () => {
    const dir = path.join(ROOT, "packages/vibe/tests");
    const checked = new Set(
      allConfigs
        .filter((rel) => rel !== "tsconfig.base.json")
        .flatMap((rel) => parseTsConfig(rel).fileNames)
        .map((file) => path.resolve(file)),
    );
    const suites = readdirSync(dir).filter((name) =>
      /\.test\.[cm]?[jt]s$/.test(name),
    );
    expect(suites.length).toBeGreaterThanOrEqual(5);
    expect(suites.filter((name) => !checked.has(path.join(dir, name)))).toEqual(
      [],
    );
  });

  test("tsc -b emits again after dist/ is removed", () => {
    const sandbox = mkdtempSync(path.join(tmpdir(), "kibi-tsc-clean-"));
    try {
      for (const rel of [
        "tsconfig.base.json",
        "types",
        "packages/plugin-sdk/tsconfig.json",
        "packages/plugin-sdk/package.json",
        "packages/plugin-sdk/src",
      ]) {
        cpSync(path.join(ROOT, rel), path.join(sandbox, rel), {
          recursive: true,
        });
      }
      symlinkSync(
        path.join(ROOT, "node_modules"),
        path.join(sandbox, "node_modules"),
        "junction",
      );
      const project = path.join(sandbox, "packages/plugin-sdk");
      const dist = path.join(project, "dist");
      const build = () => {
        const run = spawnSync(process.execPath, [TSC, "-b", project], {
          encoding: "utf8",
        });
        expect(`${run.status} ${run.stdout}${run.stderr}`).toBe("0 ");
      };
      build();
      rmSync(dist, { recursive: true });
      build();
      expect(existsSync(path.join(dist, "index.js"))).toBe(true);
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  }, 60_000);

  test("package sources emit the same JavaScript without verbatimModuleSyntax", () => {
    const changed: string[] = [];
    for (const pkg of readdirSync(path.join(ROOT, "packages"))) {
      const src = path.join(ROOT, "packages", pkg, "src");
      if (!existsSync(src)) continue;
      for (const file of listSources(src)) {
        const source = readFileSync(file, "utf8");
        const emit = (verbatimModuleSyntax: boolean) =>
          ts.transpileModule(source, {
            fileName: file,
            compilerOptions: {
              target: ts.ScriptTarget.ESNext,
              module: ts.ModuleKind.ESNext,
              jsx: ts.JsxEmit.Preserve,
              verbatimModuleSyntax,
            },
          }).outputText;
        // An import the source never uses as a value survives only the
        // verbatim emit, and loads a module nothing asked for.
        if (emit(true) !== emit(false)) {
          changed.push(path.relative(ROOT, file));
        }
      }
    }
    expect(changed).toEqual([]);
  }, 60_000);

  test("Biome allows bracket access exactly where the compiler requires it", () => {
    const strict = allConfigs
      .filter((rel) => /^packages\/[^/]+\/tsconfig\.json$/.test(rel))
      .filter(
        (rel) => parseTsConfig(rel).options.noPropertyAccessFromIndexSignature,
      )
      .map((rel) => `**/${path.dirname(rel)}/src/**`);
    const biome = readJson<{
      linter: { rules?: unknown };
      overrides: Array<{
        include: string[];
        linter: {
          rules: Record<string, Record<string, string> | undefined>;
        };
      }>;
    }>(path.join(ROOT, "biome.json"));
    expect(biome.linter.rules).toBeUndefined();
    const bracketAccess = biome.overrides.filter(
      (o) => o.linter.rules.complexity?.useLiteralKeys !== undefined,
    );
    expect(bracketAccess.flatMap((o) => o.include).sort()).toEqual(
      strict.sort(),
    );
    for (const { linter } of bracketAccess) {
      expect(linter).toEqual({
        rules: { complexity: { useLiteralKeys: "off" } },
      });
    }
    // Every other override is listed here with its reason, so none can relax a
    // rule unnoticed. The claim proof files export what they prove by design,
    // and the changed-files Biome check would fail on each one touched.
    expect(biome.overrides.filter((o) => !bracketAccess.includes(o))).toEqual([
      {
        include: ["**/tests/proofs/claims/**"],
        linter: { rules: { suspicious: { noExportsInTest: "off" } } },
      },
    ]);
  });
});
