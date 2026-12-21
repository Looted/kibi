import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..", "..");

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
      "declarationMap",
      "forceConsistentCasingInFileNames",
    ]) {
      expect(opts[flag], `tsconfig.base.json#${flag}`).toBe(true);
    }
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
    expect(opts["noImplicitAny"]).toBeUndefined();
    expect(opts["noUncheckedIndexedAccess"]).toBeUndefined();
    expect(opts["exactOptionalPropertyTypes"]).toBeUndefined();
    expect(opts["composite"]).toBe(true);
  });

  test("workspace package tsconfigs are composite and root tsconfig.json#references reaches all project configs for tsc -b", () => {
    const pkgConfigs = allConfigs.filter((rel) =>
      /^packages\/[^/]+\/tsconfig(\.[^/]+)?\.json$/.test(rel),
    );
    expect(pkgConfigs.length).toBe(19);
    for (const rel of pkgConfigs) {
      const cfg = readJson<TsConfigJson>(path.join(ROOT, rel));
      expect(cfg.compilerOptions?.["composite"], `${rel}#composite`).toBe(true);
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
    expect(rootPkg.scripts["typecheck"]).toBe("tsc -b");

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
});
