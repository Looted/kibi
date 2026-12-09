import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  devInstallCommand,
  installDependenciesCommand,
  projectPackageManager,
  uninstallCommand,
} from "../../src/utils/package-manager.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function project(): { root: string; member: string } {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-pm-"));
  roots.push(root);
  const member = path.join(root, "packages", "app");
  mkdirSync(member, { recursive: true });
  return { root, member };
}

describe("projectPackageManager", () => {
  test("is npm without a lockfile or packageManager field", () => {
    const { member } = project();
    expect(projectPackageManager(member)).toBe("npm");
    expect(devInstallCommand(member, ["a", "b"])).toBe(
      "npm install --save-dev a b",
    );
    expect(uninstallCommand(member, ["a"])).toBe("npm uninstall a");
    expect(installDependenciesCommand(member)).toBe("npm install");
  });

  test("reads the nearest lockfile, also a workspace root's", () => {
    for (const [lockfile, manager, install, remove] of [
      ["pnpm-lock.yaml", "pnpm", "pnpm add -D a", "pnpm remove a"],
      ["yarn.lock", "yarn", "yarn add -D a", "yarn remove a"],
      ["bun.lock", "bun", "bun add -d a", "bun remove a"],
      ["bun.lockb", "bun", "bun add -d a", "bun remove a"],
      [
        "package-lock.json",
        "npm",
        "npm install --save-dev a",
        "npm uninstall a",
      ],
      [
        "npm-shrinkwrap.json",
        "npm",
        "npm install --save-dev a",
        "npm uninstall a",
      ],
    ] as const) {
      const { root, member } = project();
      writeFileSync(path.join(root, lockfile), "");
      expect(projectPackageManager(member)).toBe(manager);
      expect(devInstallCommand(member, ["a"])).toBe(install);
      expect(uninstallCommand(member, ["a"])).toBe(remove);
      expect(installDependenciesCommand(member)).toBe(`${manager} install`);
    }
  });

  test("falls back to the packageManager field", () => {
    for (const [field, manager] of [
      ["pnpm@9.1.0", "pnpm"],
      ["yarn@4.5.0", "yarn"],
      ["bun@1.2.0", "bun"],
      ["npm@10.0.0", "npm"],
    ] as const) {
      const { root, member } = project();
      writeFileSync(
        path.join(root, "package.json"),
        JSON.stringify({ packageManager: field }),
      );
      expect(projectPackageManager(member)).toBe(manager);
    }
    const { root, member } = project();
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ packageManager: "deno@2" }),
    );
    writeFileSync(path.join(member, "package.json"), "{");
    expect(projectPackageManager(member)).toBe("npm");
  });

  test("prefers a member's own lockfile to the workspace root's", () => {
    const { root, member } = project();
    writeFileSync(path.join(root, "pnpm-lock.yaml"), "");
    writeFileSync(path.join(member, "yarn.lock"), "");
    expect(projectPackageManager(member)).toBe("yarn");
  });
});
