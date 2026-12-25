import { afterEach, describe, expect, mock, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  createAutoUpdateRunner,
  findKibiOpencodePluginEntry,
  invalidateKibiOpencodePackage,
  runBunInstallForOpenCodePlugin,
} from "../src/auto-update.js";

const originalXdgCacheHome = process.env.XDG_CACHE_HOME;

afterEach(() => {
  if (originalXdgCacheHome === undefined) {
    Reflect.deleteProperty(process.env, "XDG_CACHE_HOME");
  } else {
    process.env.XDG_CACHE_HOME = originalXdgCacheHome;
  }
});

function makeProjectWithPlugins(plugins: string[]): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-auto-update-"));
  fs.writeFileSync(
    path.join(tmpDir, "opencode.json"),
    JSON.stringify({ plugin: plugins }),
  );
  return tmpDir;
}

/** A local npm registry holding @getkibi/opencode at the published versions. */
function fakeRegistry(root: string) {
  const versions = new Map<string, Buffer>();
  let latest = "";
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const url = new URL(request.url);
      const tarball = url.pathname.match(/^\/tarball\/(.+)$/)?.[1];
      if (tarball) {
        const bytes = versions.get(tarball);
        return bytes === undefined
          ? new Response(null, { status: 404 })
          : new Response(new Uint8Array(bytes));
      }
      return Response.json({
        name: "@getkibi/opencode",
        "dist-tags": { latest },
        versions: Object.fromEntries(
          [...versions].map(([version, bytes]) => [
            version,
            {
              name: "@getkibi/opencode",
              version,
              dist: {
                tarball: `${url.origin}/tarball/${version}`,
                integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
              },
            },
          ]),
        ),
      });
    },
  });
  return {
    url: server.url.href,
    publish(version: string): void {
      const dir = path.join(root, `publish-${version}`);
      fs.mkdirSync(path.join(dir, "package"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "package", "package.json"),
        JSON.stringify({ name: "@getkibi/opencode", version }),
      );
      execFileSync("tar", ["-czf", "package.tgz", "package"], { cwd: dir });
      versions.set(version, fs.readFileSync(path.join(dir, "package.tgz")));
      latest = version;
    },
    stop: () => server.stop(true),
  };
}

describe("kibi-opencode auto updater", () => {
  test("detects exact semver plugin entries as pinned", () => {
    const projectDir = makeProjectWithPlugins(["kibi-opencode@0.15.0"]);
    try {
      const entry = findKibiOpencodePluginEntry(projectDir);

      expect(entry).toEqual({
        entry: "kibi-opencode@0.15.0",
        packageName: "kibi-opencode",
        isPinned: true,
        requestedVersion: "0.15.0",
        configPath: path.join(projectDir, "opencode.json"),
        host: "opencode",
      });
    } finally {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  test("does not install updates for exact semver pinned plugin entries", async () => {
    const projectDir = makeProjectWithPlugins(["kibi-opencode@0.15.0"]);
    const getCurrentVersion = mock<() => string | null>(() => "0.15.0");
    const getLatestVersion = mock<() => Promise<string | null>>(() =>
      Promise.resolve("0.16.0"),
    );
    const invalidatePackage = mock<() => boolean>(() => true);
    const runInstall = mock<() => Promise<boolean>>(() =>
      Promise.resolve(true),
    );
    const notify = mock<(message: string) => Promise<void>>(() =>
      Promise.resolve(),
    );

    try {
      const runner = createAutoUpdateRunner({
        getCurrentVersion,
        getLatestVersion,
        invalidatePackage,
        runInstall,
        notify,
        log: () => {},
      });

      const result = await runner({
        directory: projectDir,
        enabled: true,
      });

      expect(result.status).toBe("pinned");
      expect(getLatestVersion).toHaveBeenCalledTimes(1);
      expect(invalidatePackage).not.toHaveBeenCalled();
      expect(runInstall).not.toHaveBeenCalled();
      expect(notify).toHaveBeenCalledWith(
        "kibi-opencode 0.16.0 is available; current plugin entry is pinned to 0.15.0.",
      );
    } finally {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  test("invalidates cache and runs install for unpinned plugin entries", async () => {
    const projectDir = makeProjectWithPlugins(["kibi-opencode"]);
    const getCurrentVersion = mock<() => string | null>(() => "0.15.0");
    const getLatestVersion = mock<() => Promise<string | null>>(() =>
      Promise.resolve("0.16.0"),
    );
    const invalidatePackage = mock<() => boolean>(() => true);
    const runInstall = mock<() => Promise<boolean>>(() =>
      Promise.resolve(true),
    );
    const notify = mock<(message: string) => Promise<void>>(() =>
      Promise.resolve(),
    );

    try {
      const runner = createAutoUpdateRunner({
        getCurrentVersion,
        getLatestVersion,
        invalidatePackage,
        runInstall,
        notify,
        log: () => {},
      });

      const result = await runner({
        directory: projectDir,
        enabled: true,
      });

      expect(result.status).toBe("updated");
      expect(invalidatePackage).toHaveBeenCalledTimes(1);
      expect(runInstall).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenCalledWith(
        "kibi-opencode updated from 0.15.0 to 0.16.0. Restart OpenCode to apply.",
      );
    } finally {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  test("does not downgrade when latest registry version is older than current", async () => {
    const projectDir = makeProjectWithPlugins(["kibi-opencode"]);
    const invalidatePackage = mock<() => boolean>(() => true);
    const runInstall = mock<() => Promise<boolean>>(() =>
      Promise.resolve(true),
    );

    try {
      const runner = createAutoUpdateRunner({
        getCurrentVersion: () => "0.16.0",
        getLatestVersion: () => Promise.resolve("0.15.9"),
        invalidatePackage,
        runInstall,
        notify: () => Promise.resolve(),
        log: () => {},
      });

      const result = await runner({
        directory: projectDir,
        enabled: true,
      });

      expect(result.status).toBe("up-to-date");
      expect(invalidatePackage).not.toHaveBeenCalled();
      expect(runInstall).not.toHaveBeenCalled();
    } finally {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  test("updates from a prerelease to the matching stable version", async () => {
    const projectDir = makeProjectWithPlugins(["kibi-opencode"]);
    const invalidatePackage = mock<() => boolean>(() => true);
    const runInstall = mock<() => Promise<boolean>>(() =>
      Promise.resolve(true),
    );

    try {
      const runner = createAutoUpdateRunner({
        getCurrentVersion: () => "0.16.0-beta.1",
        getLatestVersion: () => Promise.resolve("0.16.0"),
        invalidatePackage,
        runInstall,
        notify: () => Promise.resolve(),
        log: () => {},
      });

      const result = await runner({
        directory: projectDir,
        enabled: true,
      });

      expect(result.status).toBe("updated");
      expect(invalidatePackage).toHaveBeenCalledTimes(1);
      expect(runInstall).toHaveBeenCalledTimes(1);
    } finally {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });

  test("invalidates documented root cache and packages cache layouts", () => {
    const cacheHome = fs.mkdtempSync(
      path.join(os.tmpdir(), "kibi-cache-home-"),
    );
    process.env.XDG_CACHE_HOME = cacheHome;
    const openCodeCache = path.join(cacheHome, "opencode");
    const rootPackage = path.join(
      openCodeCache,
      "node_modules",
      "kibi-opencode",
    );
    const packagesPackage = path.join(
      openCodeCache,
      "packages",
      "node_modules",
      "kibi-opencode",
    );
    const rootSpecifier = path.join(openCodeCache, "kibi-opencode@latest");
    const packagesSpecifier = path.join(
      openCodeCache,
      "packages",
      "kibi-opencode@latest",
    );

    for (const dir of [
      rootPackage,
      packagesPackage,
      rootSpecifier,
      packagesSpecifier,
    ]) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.mkdirSync(path.join(openCodeCache, "packages"), { recursive: true });
    fs.writeFileSync(path.join(openCodeCache, "bun.lock"), "root lock");
    fs.writeFileSync(path.join(openCodeCache, "packages", "bun.lockb"), "lock");

    try {
      expect(invalidateKibiOpencodePackage()).toBe(true);

      expect(fs.existsSync(rootPackage)).toBe(false);
      expect(fs.existsSync(packagesPackage)).toBe(false);
      expect(fs.existsSync(rootSpecifier)).toBe(false);
      expect(fs.existsSync(packagesSpecifier)).toBe(false);
      expect(fs.existsSync(path.join(openCodeCache, "bun.lock"))).toBe(false);
      expect(
        fs.existsSync(path.join(openCodeCache, "packages", "bun.lockb")),
      ).toBe(false);
    } finally {
      fs.rmSync(cacheHome, { recursive: true, force: true });
    }
  });

  test("a reinstall after invalidation installs the newer published version", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-reinstall-"));
    const registry = fakeRegistry(root);
    const saved = { ...process.env };
    try {
      process.env.XDG_CACHE_HOME = path.join(root, "cache");
      process.env.XDG_CONFIG_HOME = path.join(root, "config");
      process.env.BUN_CONFIG_REGISTRY = registry.url;
      process.env.BUN_INSTALL_CACHE_DIR = path.join(root, "bun-cache-1");
      const workspace = path.join(root, "cache", "opencode", "packages");
      fs.mkdirSync(workspace, { recursive: true });
      fs.writeFileSync(
        path.join(workspace, "package.json"),
        JSON.stringify({ dependencies: { "@getkibi/opencode": "latest" } }),
      );
      const installed = () =>
        JSON.parse(
          fs.readFileSync(
            path.join(workspace, "node_modules/@getkibi/opencode/package.json"),
            "utf8",
          ),
        ).version;

      registry.publish("1.0.0");
      expect(await runBunInstallForOpenCodePlugin()).toBe(true);
      expect(installed()).toBe("1.0.0");

      registry.publish("2.0.0");
      // A later session: Bun's cached registry manifest has expired.
      process.env.BUN_INSTALL_CACHE_DIR = path.join(root, "bun-cache-2");
      expect(invalidateKibiOpencodePackage()).toBe(true);
      expect(await runBunInstallForOpenCodePlugin()).toBe(true);
      expect(installed()).toBe("2.0.0");
    } finally {
      for (const key of [
        "XDG_CONFIG_HOME",
        "BUN_CONFIG_REGISTRY",
        "BUN_INSTALL_CACHE_DIR",
      ]) {
        if (saved[key] === undefined) Reflect.deleteProperty(process.env, key);
        else process.env[key] = saved[key];
      }
      registry.stop();
      fs.rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);

  test("skips all update work when disabled in kibi config", async () => {
    const projectDir = makeProjectWithPlugins(["kibi-opencode"]);
    const getCurrentVersion = mock<() => string | null>(() => "0.15.0");
    const getLatestVersion = mock<() => Promise<string | null>>(() =>
      Promise.resolve("0.16.0"),
    );

    try {
      const runner = createAutoUpdateRunner({
        getCurrentVersion,
        getLatestVersion,
        invalidatePackage: () => true,
        runInstall: () => Promise.resolve(true),
        notify: () => Promise.resolve(),
        log: () => {},
      });

      const result = await runner({
        directory: projectDir,
        enabled: false,
      });

      expect(result.status).toBe("disabled");
      expect(getCurrentVersion).not.toHaveBeenCalled();
      expect(getLatestVersion).not.toHaveBeenCalled();
    } finally {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });
});
