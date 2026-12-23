import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { ExecSyncOptions } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { isHookExecutable } from "../../src/commands/doctor.js";
import { execSync as isolatedExecSync } from "../helpers/isolated-env.js";

describe("kibi doctor", () => {
  let tmpDir: string;
  let homeDir: string;
  const kibiBin = path.resolve(__dirname, "../../bin/kibi");

  function execSync(
    command: string,
    options: ExecSyncOptions & { encoding: BufferEncoding },
  ): string;
  function execSync(command: string, options?: ExecSyncOptions): Buffer;
  function execSync(
    command: string,
    options?: ExecSyncOptions,
  ): string | Buffer {
    const env: NodeJS.ProcessEnv = {
      ...(options?.env ?? {}),
      HOME: homeDir,
      USERPROFILE: homeDir,
      XDG_CACHE_HOME: path.join(homeDir, ".cache"),
      CODEX_HOME: path.join(homeDir, ".codex"),
    };
    return isolatedExecSync(command, { ...options, env });
  }

  beforeEach(() => {
    tmpDir = mkdtempSync(path.join(os.tmpdir(), "kibi-test-doctor-"));
    homeDir = mkdtempSync(path.join(os.tmpdir(), "kibi-test-doctor-home-"));
    const localBin = path.join(tmpDir, "node_modules", ".bin");
    mkdirSync(localBin, { recursive: true });
    writeFileSync(path.join(localBin, "kibi"), "#!/bin/sh\n", { mode: 0o755 });
  });

  afterEach(() => {
    if (tmpDir && existsSync(tmpDir)) {
      rmSync(tmpDir, { recursive: true, force: true });
    }
    if (homeDir && existsSync(homeDir)) {
      rmSync(homeDir, { recursive: true, force: true });
    }
  });

  test("passes all checks in valid environment", () => {
    execSync("git init -b main", { cwd: tmpDir });
    execSync(`bun ${kibiBin} init`, {
      cwd: tmpDir,
      stdio: "pipe",
    });

    const output = execSync(`bun ${kibiBin} doctor`, {
      cwd: tmpDir,
      encoding: "utf-8",
    });

    expect(output).toContain("✓");
    expect(output).not.toContain("✗");
  });

  test("detects SWI-Prolog installation", () => {
    execSync("git init -b main", { cwd: tmpDir });
    execSync(`bun ${kibiBin} init`, {
      cwd: tmpDir,
      stdio: "pipe",
    });

    const output = execSync(`bun ${kibiBin} doctor`, {
      cwd: tmpDir,
      encoding: "utf-8",
    });

    expect(output).toContain("SWI-Prolog");
  });

  test("checks .kb/ directory exists", () => {
    execSync("git init -b main", { cwd: tmpDir });

    try {
      execSync(`bun ${kibiBin} doctor`, {
        cwd: tmpDir,
        encoding: "utf-8",
        stdio: "pipe",
      });
      throw new Error("Should have failed");
    } catch (err) {
      const error = err as {
        status: number;
        stderr?: { toString(): string };
        stdout?: { toString(): string };
      };
      expect(error.status).toBe(1);
      const output = error.stdout?.toString() || error.stderr?.toString() || "";
      expect(output).toContain("✗");
      expect(output).toContain(".kb");
    }
  });

  test("validates manifest.json is valid JSON", () => {
    execSync("git init -b main", { cwd: tmpDir });
    mkdirSync(path.join(tmpDir, ".kb"));
    writeFileSync(path.join(tmpDir, ".kb/manifest.json"), "{invalid json");

    try {
      execSync(`bun ${kibiBin} doctor`, {
        cwd: tmpDir,
        encoding: "utf-8",
        stdio: "pipe",
      });
      throw new Error("Should have failed");
    } catch (err) {
      const error = err as {
        status: number;
        stderr?: { toString(): string };
        stdout?: { toString(): string };
      };
      expect(error.status).toBe(1);
      const output = error.stdout?.toString() || error.stderr?.toString() || "";
      expect(output).toContain("✗");
    }
  });

  test("checks git repository exists", () => {
    mkdirSync(path.join(tmpDir, ".kb"));
    writeFileSync(
      path.join(tmpDir, ".kb/manifest.json"),
      JSON.stringify({
        manifestVersion: 1,
        schemaVersion: 5,
        semanticAdvisorBackfill: "not_applicable",
      }),
    );

    try {
      execSync(`bun ${kibiBin} doctor`, {
        cwd: tmpDir,
        encoding: "utf-8",
        stdio: "pipe",
      });
      throw new Error("Should have failed");
    } catch (err) {
      const error = err as {
        status: number;
        stderr?: { toString(): string };
        stdout?: { toString(): string };
      };
      expect(error.status).toBe(1);
      const output = error.stdout?.toString() || error.stderr?.toString() || "";
      expect(output).toContain("✗");
      expect(output.toLowerCase()).toContain("git");
    }
  });

  test("provides remediation suggestions for missing .kb/", () => {
    execSync("git init -b main", { cwd: tmpDir });

    try {
      execSync(`bun ${kibiBin} doctor`, {
        cwd: tmpDir,
        encoding: "utf-8",
        stdio: "pipe",
      });
      throw new Error("Should have failed");
    } catch (err) {
      const error = err as {
        status: number;
        stderr?: { toString(): string };
        stdout?: { toString(): string };
      };
      const output = error.stdout?.toString() || error.stderr?.toString() || "";
      expect(output.toLowerCase()).toContain("kibi init");
    }
  });

  test("checks git hooks if --hooks was used", () => {
    execSync("git init -b main", { cwd: tmpDir });
    execSync(`bun ${kibiBin} init`, {
      cwd: tmpDir,
      stdio: "pipe",
    });

    const output = execSync(`bun ${kibiBin} doctor`, {
      cwd: tmpDir,
      encoding: "utf8",
    });

    expect(output).toContain("hooks");
  });

  test("checks pre-commit hook if --hooks was used", () => {
    execSync("git init -b main", { cwd: tmpDir });
    execSync(`bun ${kibiBin} init`, {
      cwd: tmpDir,
      stdio: "pipe",
    });

    const output = execSync(`bun ${kibiBin} doctor`, {
      cwd: tmpDir,
      encoding: "utf8",
    });

    expect(output).toContain("pre-commit");
  });

  test("exits with code 0 if all checks pass", () => {
    execSync("git init -b main", { cwd: tmpDir });
    execSync(`bun ${kibiBin} init`, {
      cwd: tmpDir,
      stdio: "pipe",
    });

    const result = execSync(`bun ${kibiBin} doctor`, {
      cwd: tmpDir,
      encoding: "utf-8",
    });

    expect(result).toBeDefined();
  });

  test("exits with code 1 if any check fails", () => {
    try {
      execSync(`bun ${kibiBin} doctor`, {
        cwd: tmpDir,
        encoding: "utf-8",
        stdio: "pipe",
      });
      throw new Error("Should have failed");
    } catch (err) {
      const error = err as { status: number };
      expect(error.status).toBe(1);
    }
  });

  test("reports checks in order", () => {
    execSync("git init -b main", { cwd: tmpDir });
    execSync(`bun ${kibiBin} init`, {
      cwd: tmpDir,
      stdio: "pipe",
    });

    const output = execSync(`bun ${kibiBin} doctor`, {
      cwd: tmpDir,
      encoding: "utf-8",
    });

    const lines = output.split("\n");
    const checkOrder = ["SWI-Prolog", ".kb", "manifest", "repository"];

    let lastIndex = -1;
    for (const check of checkOrder) {
      const index = lines.findIndex((line: string) => line.includes(check));
      expect(index).toBeGreaterThan(-1);
      expect(index).toBeGreaterThan(lastIndex);
      lastIndex = index;
    }
  });

  test("treats extensionless hook files as executable on win32 without POSIX exec bits", () => {
    expect(isHookExecutable(0o100666, "win32")).toBe(true);
    expect(isHookExecutable(0o100666, "linux")).toBe(false);
    expect(isHookExecutable(0o100755, "linux")).toBe(true);
    expect(isHookExecutable(0o100755)).toBe(true);
  });
});
