import { describe, expect, test } from "bun:test";
import type { BaselinePackages } from "../differential/baseline";
import {
  type SideDeps,
  candidateSide,
  installBaseline,
} from "../differential/sides";
import type { CliResult } from "../differential/types";

const BASELINE: BaselinePackages = {
  release: "2026.12.3",
  versions: {
    "@getkibi/cli": "2.48.0",
    "@getkibi/mcp": "3.32.0",
    "@getkibi/codex": "2.16.3",
  },
  all: {},
};
const MARKER =
  "/cache/kibi-differential-2026.12.3-2.48.0-3.32.0-2.16.3/node_modules/@getkibi/cli/package.json";

function deps(
  options: { existing?: string[]; install?: Partial<CliResult> } = {},
) {
  const files = new Set(options.existing ?? []);
  const spawned: { command: string; args: readonly string[]; cwd: string }[] =
    [];
  const written: Record<string, string> = {};
  const made: string[] = [];
  const value: SideDeps = {
    spawn: async (command, args, spawnOptions) => {
      spawned.push({ command, args, cwd: spawnOptions.cwd });
      if (options.install?.code === undefined || options.install.code === 0)
        files.add(MARKER);
      return {
        code: 0,
        signal: null,
        stdout: "",
        stderr: "",
        timedOut: false,
        ...options.install,
      };
    },
    exists: (file) => files.has(file),
    mkdir: (directory) => void made.push(directory),
    writeFile: (file, text) => {
      written[file] = text;
    },
    readFile: (file) => {
      if (file.endsWith("release.json")) return '{"release":"2026.12.4"}';
      return `{"version":"${file.includes("cli") ? "2.49.0" : "9.9.9"}"}`;
    },
    env: { PATH: "/bin" },
  };
  return { value, spawned, written, made };
}

describe("installBaseline", () => {
  test("installs the three published packages into a cache directory named by the release", async () => {
    const { value, spawned, written, made } = deps();
    const side = await installBaseline(BASELINE, "/cache", value);
    expect(spawned).toHaveLength(1);
    expect(spawned[0]?.command).toBe("npm");
    expect(spawned[0]?.args.slice(-3)).toEqual([
      "@getkibi/cli@2.48.0",
      "@getkibi/mcp@3.32.0",
      "@getkibi/codex@2.16.3",
    ]);
    expect(made).toEqual([
      "/cache/kibi-differential-2026.12.3-2.48.0-3.32.0-2.16.3",
    ]);
    expect(Object.keys(written)[0]).toEndWith("/package.json");
    expect(side.name).toBe("baseline");
    expect(side.kibi).toEndWith("node_modules/@getkibi/cli/bin/kibi");
    expect(side.kibiMcp).toEndWith("node_modules/@getkibi/mcp/bin/kibi-mcp");
    expect(side.codexHookRunner).toEndWith(
      "node_modules/@getkibi/codex/bin/hook-runner.mjs",
    );
    expect(side.versions).toEqual(["2026.12.3", "2.48.0", "3.32.0", "2.16.3"]);
    expect(side.label).toContain("release 2026.12.3 (@getkibi/cli 2.48.0");
  });

  test("reuses an install that is already in the cache", async () => {
    const { value, spawned } = deps({ existing: [MARKER] });
    await installBaseline(BASELINE, "/cache", value);
    expect(spawned).toEqual([]);
  });

  test("reports a failed install with npm's error", async () => {
    const { value } = deps({ install: { code: 1, stderr: "E404" } });
    await expect(installBaseline(BASELINE, "/cache", value)).rejects.toThrow(
      /npm install of .* failed \(exit 1\):\nE404/,
    );
  });
});

describe("candidateSide", () => {
  test("points at this checkout's packages and reads their versions", () => {
    const side = candidateSide("/repo", deps().value);
    expect(side.name).toBe("candidate");
    expect(side.kibi).toBe("/repo/packages/cli/bin/kibi");
    expect(side.kibiMcp).toBe("/repo/packages/mcp/bin/kibi-mcp");
    expect(side.codexHookRunner).toBe(
      "/repo/packages/codex/bin/hook-runner.mjs",
    );
    expect(side.versions).toEqual(["2026.12.4", "2.49.0", "9.9.9", "9.9.9"]);
  });
});
