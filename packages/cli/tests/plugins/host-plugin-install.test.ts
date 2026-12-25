import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os, { tmpdir } from "node:os";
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

const listed = manifest({
  "@getkibi/opencode": "3.6.1",
  "@getkibi/codex": "2.16.2",
  "@getkibi/cursor": "2.17.2",
});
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

  test("resolves the default home from env before os.homedir() on POSIX and Windows", () => {
    const posixHome = temp();
    const winHome = temp();
    const fallbackHome = temp();
    const workspace = temp();
    plugin(
      path.join(posixHome, ".config", "opencode"),
      "@getkibi/opencode",
      "3.1.0",
    );
    plugin(
      path.join(posixHome, "AppData", "Roaming", "opencode"),
      "@getkibi/opencode",
      "3.1.5",
    );
    plugin(
      path.join(winHome, "AppData", "Roaming", "opencode"),
      "@getkibi/opencode",
      "3.2.0",
    );
    plugin(
      path.join(fallbackHome, ".config", "opencode"),
      "@getkibi/opencode",
      "3.3.0",
    );
    plugin(
      path.join(fallbackHome, "AppData", "Roaming", "opencode"),
      "@getkibi/opencode",
      "3.3.5",
    );
    const homedirSpy = spyOn(os, "homedir").mockReturnValue(fallbackHome);
    try {
      expect(
        findHostPluginInstalls(workspace, {
          platform: "linux",
          env: { HOME: posixHome, USERPROFILE: winHome },
        }).map((install) => install.version),
      ).toEqual(["3.1.0"]);
      expect(
        findHostPluginInstalls(workspace, {
          platform: "win32",
          env: { USERPROFILE: winHome, HOME: posixHome },
        }).map((install) => install.version),
      ).toEqual(["3.2.0"]);
      expect(
        findHostPluginInstalls(workspace, {
          platform: "win32",
          env: { USERPROFILE: "", HOME: posixHome },
        }).map((install) => install.version),
      ).toEqual(["3.1.5"]);
      expect(
        findHostPluginInstalls(workspace, {
          platform: "linux",
          env: { HOME: "" },
        }).map((install) => install.version),
      ).toEqual(["3.3.0"]);
      expect(
        findHostPluginInstalls(workspace, {
          platform: "win32",
          env: { USERPROFILE: "", HOME: "" },
        }).map((install) => install.version),
      ).toEqual(["3.3.5"]);
    } finally {
      homedirSpy.mockRestore();
    }
  });

  test("kibi doctor --format json reads host plugin installs from HOME", async () => {
    const isolatedHome = temp();
    const workspace = temp();
    const cliBin = path.resolve(import.meta.dir, "../../bin/kibi");
    const runDoctor = async () => {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        HOME: isolatedHome,
        XDG_CACHE_HOME: path.join(isolatedHome, ".cache"),
        CODEX_HOME: path.join(isolatedHome, ".codex"),
        KIBI_TELEMETRY: "0",
        GIT_CEILING_DIRECTORIES: path.dirname(workspace),
      };
      for (const key of [
        "KIBI_BRANCH",
        "KIBI_WORKSPACE",
        "KIBI_PROJECT_ROOT",
        "KIBI_ROOT",
        "KB_PATH",
      ]) {
        Reflect.deleteProperty(env, key);
      }
      let stdout = "";
      const child = spawn("node", [cliBin, "doctor", "--format", "json"], {
        cwd: workspace,
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      child.stdout.on("data", (chunk) => {
        stdout += String(chunk);
      });
      await new Promise<number | null>((resolve) =>
        child.on("close", (code) => resolve(code)),
      );
      const report = JSON.parse(stdout) as {
        checks: Array<{ name: string; warning?: boolean; message: string }>;
      };
      const hostCheck = report.checks.find(
        (entry) => entry.name === "Host plugins",
      );
      expect(hostCheck).toBeDefined();
      return hostCheck as { name: string; warning?: boolean; message: string };
    };

    const empty = await runDoctor();
    expect(empty.message).toStartWith(
      "No opencode, codex, cursor, pi, dsh plugin install found",
    );

    write(
      path.join(
        isolatedHome,
        ".cursor",
        "plugins",
        "local",
        "kibi-cursor",
        ".cursor-plugin",
        "plugin.json",
      ),
      JSON.stringify({ name: "kibi-cursor", version: "0.0.1" }),
    );
    const skewed = await runDoctor();
    expect(skewed.warning).toBe(true);
    expect(skewed.message).toContain("cursor @getkibi/cursor 0.0.1");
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

describe("marketplace plugins of Codex and Cursor", () => {
  function codexPlugin(
    home: string,
    version: string,
    marketplace = "kibi",
  ): string {
    const directory = path.join(
      home,
      ".codex",
      "plugins",
      "cache",
      marketplace,
      "kibi-codex",
      version,
    );
    write(
      path.join(directory, ".codex-plugin", "plugin.json"),
      JSON.stringify({ name: "kibi-codex", version }),
    );
    return directory;
  }

  test("finds Codex cache versions, a CODEX_HOME one, and Cursor's local and cached copies", () => {
    const home = temp();
    const workspace = temp();
    const first = codexPlugin(home, "2.15.0");
    const second = codexPlugin(home, "2.16.2", "other");
    write(
      path.join(
        home,
        ".cursor",
        "plugins",
        "local",
        "kibi-cursor",
        ".cursor-plugin",
        "plugin.json",
      ),
      JSON.stringify({ name: "kibi-cursor", version: "2.16.0" }),
    );
    write(
      path.join(
        home,
        ".cursor",
        "plugins",
        "cache",
        "m",
        "kibi-cursor",
        "2.17.2",
        ".cursor-plugin",
        "plugin.json",
      ),
      JSON.stringify({ name: "kibi-cursor", version: "2.17.2" }),
    );
    const custom = temp();
    write(
      path.join(
        custom,
        "plugins",
        "local",
        "kibi-codex",
        ".codex-plugin",
        "plugin.json",
      ),
      JSON.stringify({ name: "kibi-codex", version: "2.14.0" }),
    );
    // Another plugin under the same layout, or a manifest without a version, is not Kibi's.
    write(
      path.join(
        home,
        ".codex",
        "plugins",
        "cache",
        "kibi",
        "kibi-codex",
        "bad",
        ".codex-plugin",
        "plugin.json",
      ),
      JSON.stringify({ name: "kibi-codex" }),
    );
    write(
      path.join(
        home,
        ".cursor",
        "plugins",
        "local",
        "other",
        ".cursor-plugin",
        "plugin.json",
      ),
      JSON.stringify({ name: "other", version: "1.0.0" }),
    );

    const found = findHostPluginInstalls(workspace, { home, ...linux });
    expect(
      found
        .filter((install) => install.host !== "opencode")
        .map(({ host, version, source, location }) => ({
          host,
          version,
          source,
          location,
        }))
        .sort((a, b) =>
          `${a.host}${a.version}`.localeCompare(`${b.host}${b.version}`),
        ),
    ).toEqual([
      {
        host: "codex",
        version: "2.15.0",
        source: "marketplace_plugin",
        location: first,
      },
      {
        host: "codex",
        version: "2.16.2",
        source: "marketplace_plugin",
        location: second,
      },
      {
        host: "cursor",
        version: "2.16.0",
        source: "marketplace_plugin",
        location: path.join(home, ".cursor", "plugins", "local", "kibi-cursor"),
      },
      {
        host: "cursor",
        version: "2.17.2",
        source: "marketplace_plugin",
        location: path.join(
          home,
          ".cursor",
          "plugins",
          "cache",
          "m",
          "kibi-cursor",
          "2.17.2",
        ),
      },
    ]);
    expect(
      findHostPluginInstalls(workspace, {
        home,
        platform: "linux",
        env: { CODEX_HOME: custom },
      }).filter((install) => install.host === "codex"),
    ).toEqual([
      {
        host: "codex",
        packageName: "@getkibi/codex",
        version: "2.14.0",
        source: "marketplace_plugin",
        location: path.join(custom, "plugins", "local", "kibi-codex"),
      },
    ]);
  });

  test("finds the Pi package in the agent directory and the project", () => {
    const home = temp();
    const workspace = temp();
    plugin(path.join(home, ".pi", "agent", "npm"), "@getkibi/pi", "0.1.0");
    plugin(path.join(workspace, ".pi", "npm"), "@getkibi/pi", "0.2.0");
    const installs = findHostPluginInstalls(workspace, { home, ...linux });
    expect(installs.map(({ host, version }) => [host, version])).toEqual([
      ["pi", "0.1.0"],
      ["pi", "0.2.0"],
    ]);
    const [older] = hostPluginSkew(
      manifest({ "@getkibi/pi": "0.2.0" }),
      installs,
    );
    expect(older?.direction).toBe("older");
    expect(hostPluginUpgrade(older as never)).toContain(
      "pi install npm:@getkibi/pi@0.2.0",
    );
    // PI_CODING_AGENT_DIR moves the agent directory.
    const moved = temp();
    plugin(path.join(moved, "npm"), "@getkibi/pi", "0.3.0");
    expect(
      findHostPluginInstalls(temp(), {
        home,
        platform: "linux",
        env: { PI_CODING_AGENT_DIR: moved },
      }).map(({ version }) => version),
    ).toEqual(["0.3.0"]);
  });

  test("compares each host's plugin with the version the release lists for it", () => {
    const home = temp();
    codexPlugin(home, "2.15.0");
    codexPlugin(home, "2.16.2", "current");
    const installs = findHostPluginInstalls(temp(), { home, ...linux });
    const skews = hostPluginSkew(listed, installs);
    expect(
      skews.map((skew) => [
        skew.install.host,
        skew.install.version,
        skew.listed,
        skew.direction,
      ]),
    ).toEqual([["codex", "2.15.0", "2.16.2", "older"]]);
    expect(hostPluginUpgrade(skews[0] as never)).toContain("kibi-codex plugin");
    // A host the release lists no version for has nothing to compare.
    expect(hostPluginSkew(manifest({}), installs)).toEqual([]);
    const result = checkHostPlugins(listed, installs);
    expect(result.warning).toBe(true);
    expect(result.message).toContain(
      "codex @getkibi/codex 2.15.0 (installed; release lists 2.16.2)",
    );
    expect(result.message).toContain(
      "not version-checked: claude, zcode, antigravity, vibe, openclaw",
    );
    expect(result.details).toMatchObject({
      checkedHosts: ["opencode", "codex", "cursor", "pi", "dsh"],
      uncheckedHosts: ["claude", "zcode", "antigravity", "vibe", "openclaw"],
    });
  });

  test("names the Cursor step for a skewed local copy", () => {
    const upgrade = hostPluginUpgrade({
      install: {
        host: "cursor",
        packageName: "@getkibi/cursor",
        version: "2.16.0",
        source: "marketplace_plugin",
        location: "/h/.cursor/plugins/local/kibi-cursor",
      },
      listed: "2.17.2",
      direction: "older",
    });
    expect(upgrade).toContain(
      "kibi-cursor plugin in /h/.cursor/plugins/local/kibi-cursor",
    );
    expect(upgrade).toContain("reload Cursor");
  });
});

describe("dsh profile plugins", () => {
  test("finds @getkibi/dsh in each profile, under DSH_HOME or ~/.dsh, and names the step", () => {
    const home = temp();
    const workspace = temp();
    const profile = path.join(home, ".dsh", "profiles", "headless");
    plugin(profile, "@getkibi/dsh", "0.0.9");
    plugin(path.join(home, ".dsh", "profiles", "web"), "other", "1.0.0");
    const installs = findHostPluginInstalls(workspace, { home, ...linux });
    expect(installs).toEqual([
      {
        host: "dsh",
        packageName: "@getkibi/dsh",
        version: "0.0.9",
        source: "dsh_profile",
        location: profile,
      },
    ]);

    const release = manifest({ "@getkibi/dsh": "0.1.0" });
    const [skew] = hostPluginSkew(release, installs);
    expect(skew?.direction).toBe("older");
    expect(hostPluginUpgrade(skew as NonNullable<typeof skew>)).toBe(
      "Run: dsh plugin --profile headless add @getkibi/dsh@0.1.0, then restart dsh (Kibi lists @getkibi/dsh 0.1.0).",
    );

    const elsewhere = temp();
    plugin(path.join(elsewhere, "profiles", "ci"), "@getkibi/dsh", "0.1.0");
    expect(
      findHostPluginInstalls(workspace, {
        home,
        platform: "linux",
        env: { DSH_HOME: elsewhere },
      }).map((install) => install.location),
    ).toEqual([path.join(elsewhere, "profiles", "ci")]);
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
        "No opencode, codex, cursor, pi, dsh plugin install found (not version-checked: claude, zcode, antigravity, vibe, openclaw)",
    });
    expect(checkHostPlugins(null, [found("3.4.0")])).toMatchObject({
      passed: true,
      message:
        "opencode 3.4.0 (no release manifest to compare with; not version-checked: claude, zcode, antigravity, vibe, openclaw)",
    });
    const same = checkHostPlugins(listed, [found("3.6.1")]);
    expect(same).toMatchObject({
      passed: true,
      message:
        "opencode 3.6.1 match Kibi 2026.12.1 (not version-checked: claude, zcode, antigravity, vibe, openclaw)",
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
      "Version skew for Kibi 2026.12.1: opencode @getkibi/opencode 3.4.0 (pinned; release lists 3.6.1), opencode @getkibi/opencode 3.5.0 (installed; release lists 3.6.1) (not version-checked: claude, zcode, antigravity, vibe, openclaw)",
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
