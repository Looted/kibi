import { describe, expect, test } from "bun:test";
import path from "node:path";
import {
  assertPureNodeRuntime,
  parseSmokeArgs,
} from "../node-runtime-contract.mjs";

describe("node-runtime-contract-smoke helpers", () => {
  test("assertPureNodeRuntime rejects Bun globals, Node < 22, and mismatched expected major", () => {
    expect(() =>
      assertPureNodeRuntime({
        globals: { Bun: {} },
        nodeVersion: "24.21.0",
      }),
    ).toThrow(/Node\.js, not Bun/);
    // With no arguments it judges the running process, which here is Bun.
    expect(() => assertPureNodeRuntime()).toThrow(/Node\.js, not Bun/);

    expect(() =>
      assertPureNodeRuntime({
        globals: {},
        nodeVersion: "20.18.1",
      }),
    ).toThrow(/Expected Node\.js >= 22/);

    expect(() =>
      assertPureNodeRuntime({
        globals: {},
        nodeVersion: "24.21.0",
        expectedMajor: 22,
      }),
    ).toThrow(/Expected Node\.js major 22/);

    expect(
      assertPureNodeRuntime({
        globals: {},
        nodeVersion: "22.14.0",
        expectedMajor: 22,
      }),
    ).toBe(22);

    expect(
      assertPureNodeRuntime({
        globals: {},
        nodeVersion: "24.21.0",
        expectedMajor: 24,
      }),
    ).toBe(24);
  });

  test("parseSmokeArgs parses --tarballs, --expect-node-major, and --repo-root and rejects invalid inputs", () => {
    const parsed = parseSmokeArgs([
      "--tarballs",
      "packages",
      "--expect-node-major",
      "22",
      "--repo-root",
      ".",
    ]);
    expect(parsed).toEqual({
      packagesDir: path.resolve("packages"),
      expectedMajor: 22,
      repoRoot: path.resolve("."),
    });

    expect(() => parseSmokeArgs([])).toThrow(
      /Usage: node-runtime-contract-smoke/,
    );
    expect(() =>
      parseSmokeArgs(["--tarballs", "packages", "--expect-node-major", "20"]),
    ).toThrow(/Invalid --expect-node-major/);
    expect(() =>
      parseSmokeArgs(["--tarballs", "packages", "--unknown"]),
    ).toThrow(/Unknown argument: --unknown/);
  });
});
