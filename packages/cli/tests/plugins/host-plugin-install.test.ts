import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { checkHostPlugins } from "../../src/commands/doctor.js";
import type { KibiReleaseManifest } from "../../src/kibi-release.js";
import {
  findHostPluginInstalls,
  hostPluginSkew,
  hostPluginUpgrade,
  isOlderVersion,
} from "../../src/plugins/host-plugin-install.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function temp(): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-host-plugin-"));
  roots.push(root);
  return root;
}

function write(file: string, content: string): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function manifest(packages: Record<string, string>): KibiReleaseManifest {
  return {
    release: "2026.12.1",
    date: "2026-12-08",
    packages,
    compatibility: {
      kbSchema: { current: 20, migratesFrom: 1 },
      operationProtocol: 1,
      pluginApi: "kibi.plugin.v1",
    },
  };
}

const listed = manifest({ "@getkibi/opencode": "3.6.1" });
const linux = { platform: "linux" as const, env: {} };

function plugin(dir: string, name: string, version: string): void {
  write(
    path.join(dir, "node_modules", name, "package.json"),
    JSON.stringify({ name, version }),
  );
}

describe("findHostPluginInstalls", () => {
  test("finds exact pins in project and user config, with comments, and ignores ranges", () => {
    const home = temp();
    const workspace = temp();
    write(
      path.join(workspace, "opencode.jsonc"),
      '{\n // comment\n "plugin": ["@getkibi/opencode@3.4.0", "other", 5]\n}',
    );
    write(
      path.join(workspace, ".opencode", "opencode.json"),
      '{"plugin":["kibi-opencode@3.3.0","@getkibi/opencode@latest","@getkibi/opencode"]}',
    );
    write(
      path.join(home, ".config", "opencode", "opencode.json"),
      '{"plugin":"not a list"}',
    );
    write(path.join(workspace, "opencode.json"), "{ not json");
    expect(
      findHostPluginInstalls(workspace, { home, ...linux }).map(
        ({ packageName, version, source }) => [packageName, version, source],
      ),
    ).toEqual([
      ["@getkibi/opencode", "3.4.0", "pinned_entry"],
      ["kibi-opencode", "3.3.0", "pinned_entry"],
    ]);
  });

  test("finds packages OpenCode installed in its config and cache directories", () => {
    const home = temp();
    const workspace = temp();
    plugin(
      path.join(home, ".config", "opencode"),
      "@getkibi/opencode",
      "3.4.0",
    );
    plugin(path.join(home, ".cache", "opencode"), "kibi-opencode", "3.1.0");
    // Bun's per-specifier directories, scoped and unscoped.
    plugin(
      path.join(
        home,
        ".cache",
        "opencode",
        "packages",
        "@getkibi",
        "opencode@latest",
      ),
      "@getkibi/opencode",
      "3.5.0",
    );
    plugin(
      path.join(home, ".cache", "opencode", "packages", "kibi-opencode@latest"),
      "kibi-opencode",
      "3.2.0",
    );
    // A package.json that names another package is not the plugin.
    write(
      path.join(
        home,
        ".cache",
        "opencode",
        "packages",
        "node_modules",
        "@getkibi",
        "opencode",
        "package.json",
      ),
      JSON.stringify({ name: "something-else", version: "9.9.9" }),
    );
    expect(
      findHostPluginInstalls(workspace, { home, ...linux })
        .map((install) => `${install.packageName}@${install.version}`)
        .sort(),
    ).toEqual([
      "@getkibi/opencode@3.4.0",
      "@getkibi/opencode@3.5.0",
      "kibi-opencode@3.1.0",
      "kibi-opencode@3.2.0",
    ]);
  });

  test("a scope directory that cannot be listed holds no install", () => {
    const home = temp();
    write(
      path.join(home, ".config", "opencode", "@getkibi"),
      "not a directory",
    );
    expect(findHostPluginInstalls(temp(), { home, ...linux })).toEqual([]);
  });

  test("uses each platform's OpenCode directories", () => {
    const home = temp();
    const workspace = temp();
    plugin(
      path.join(home, "Library", "Caches", "opencode"),
      "@getkibi/opencode",
      "3.4.0",
    );
    expect(
      findHostPluginInstalls(workspace, { home, platform: "darwin", env: {} }),
    ).toHaveLength(1);
    const appData = path.join(home, "roaming");
    const local = path.join(home, "local");
    plugin(path.join(appData, "opencode"), "@getkibi/opencode", "3.4.0");
    plugin(path.join(local, "opencode"), "@getkibi/opencode", "3.4.1");
    expect(
      findHostPluginInstalls(workspace, {
        home,
        platform: "win32",
        env: { APPDATA: appData, LOCALAPPDATA: local },
      }).map((install) => install.version),
    ).toEqual(["3.4.0", "3.4.1"]);
    plugin(
      path.join(home, "AppData", "Roaming", "opencode"),
      "@getkibi/opencode",
      "3.3.3",
    );
    expect(
      findHostPluginInstalls(workspace, {
        home,
        platform: "win32",
        env: {},
      }).map((install) => install.version),
    ).toEqual(["3.3.3"]);
    const xdg = path.join(home, "xdg");
    plugin(path.join(xdg, "opencode"), "@getkibi/opencode", "3.2.2");
    expect(
      findHostPluginInstalls(workspace, {
        home,
        platform: "linux",
        env: { XDG_CACHE_HOME: xdg },
      }).map((install) => install.version),
    ).toEqual(["3.2.2"]);
  });

  test("defaults to this machine's home, platform and environment", () => {
    expect(Array.isArray(findHostPluginInstalls(temp()))).toBe(true);
  });
});

describe("version comparison", () => {
  test("orders releases by their numbers", () => {
    expect(isOlderVersion("3.4.0", "3.6.1")).toBe(true);
    expect(isOlderVersion("3.6.1", "3.4.0")).toBe(false);
    expect(isOlderVersion("3.6.1", "3.6.1")).toBe(false);
    expect(isOlderVersion("2.9.9", "3.0.0")).toBe(true);
    expect(isOlderVersion("3.6.0-dev.1", "3.6.1")).toBe(true);
    expect(isOlderVersion("3", "3.0.1")).toBe(true);
  });

  test("reports older and newer installs, and a dev build of the listed version is fine", () => {
    const install = (version: string) =>
      ({
        host: "opencode",
        packageName: "@getkibi/opencode",
        version,
        source: "installed_package",
        location: "/cache",
      }) as const;
    const skews = hostPluginSkew(listed, [
      install("3.4.0"),
      install("3.6.1"),
      install("3.6.1-dev.abc"),
      install("3.9.0"),
    ]);
    expect(skews.map((skew) => [skew.install.version, skew.direction])).toEqual(
      [
        ["3.4.0", "older"],
        ["3.9.0", "newer"],
      ],
    );
    expect(
      hostPluginSkew(manifest({ "kibi-opencode": "3.6.1" }), [
        install("3.4.0"),
      ]),
    ).toHaveLength(1);
    expect(hostPluginSkew(manifest({}), [install("3.4.0")])).toEqual([]);
  });

  test("names the step that fixes each kind of skew", () => {
    const base = {
      host: "opencode",
      packageName: "kibi-opencode",
      location: "/cfg/opencode.json",
    } as const;
    const pinned = {
      ...base,
      version: "3.4.0",
      source: "pinned_entry",
    } as const;
    expect(
      hostPluginUpgrade({
        install: pinned,
        listed: "3.6.1",
        direction: "older",
      }),
    ).toBe(
      'Change "kibi-opencode@3.4.0" in /cfg/opencode.json to "@getkibi/opencode" (it then updates itself) or to "@getkibi/opencode@3.6.1", then restart OpenCode.',
    );
    const cached = {
      ...base,
      version: "3.4.0",
      source: "installed_package",
      location: "/cache",
    } as const;
    expect(
      hostPluginUpgrade({
        install: cached,
        listed: "3.6.1",
        direction: "older",
      }),
    ).toContain("cd /cache && bun add @getkibi/opencode@3.6.1");
    expect(
      hostPluginUpgrade({
        install: cached,
        listed: "3.6.1",
        direction: "newer",
      }),
    ).toContain("npm install --save-dev @getkibi/cli@latest");
  });
});

describe("checkHostPlugins", () => {
  const found = (
    version: string,
    source: "pinned_entry" | "installed_package" = "pinned_entry",
  ) =>
    ({
      host: "opencode",
      packageName: "@getkibi/opencode",
      version,
      source,
      location: "/cfg/opencode.json",
    }) as const;

  test("is quiet without a plugin, without a manifest and when versions match", () => {
    expect(checkHostPlugins(listed, [])).toMatchObject({
      passed: true,
      message:
        "No install found (the plugins of the other hosts are not version-checked)",
    });
    expect(checkHostPlugins(null, [found("3.4.0")])).toMatchObject({
      passed: true,
      message:
        "3.4.0 (no release manifest to compare with; the plugins of the other hosts are not version-checked)",
    });
    const same = checkHostPlugins(listed, [found("3.6.1")]);
    expect(same).toMatchObject({
      passed: true,
      message:
        "Matches Kibi 2026.12.1 (the plugins of the other hosts are not version-checked)",
    });
    expect(same.warning).toBeUndefined();
  });

  test("warns about a plugin that is not the release's, with the upgrade step", () => {
    const result = checkHostPlugins(listed, [
      found("3.4.0"),
      found("3.5.0", "installed_package"),
    ]);
    expect(result.passed).toBe(true);
    expect(result.warning).toBe(true);
    expect(result.message).toBe(
      "Version skew for Kibi 2026.12.1: @getkibi/opencode 3.4.0 (pinned; release lists 3.6.1), @getkibi/opencode 3.5.0 (installed; release lists 3.6.1)",
    );
    expect(result.remediation).toContain(
      'to "@getkibi/opencode@3.6.1", then restart OpenCode.',
    );
    expect(result.details).toMatchObject({
      skews: [
        { listed: "3.6.1", direction: "older" },
        { listed: "3.6.1", direction: "older" },
      ],
    });
  });

  test("reads this process's release and workspace by default", () => {
    expect(checkHostPlugins().passed).toBe(true);
  });
});
