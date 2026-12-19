import { afterEach, describe, expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as logger from "../src/logger";

const dirs: string[] = [];
function tempFile(...segments: string[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-logger-file-"));
  dirs.push(dir);
  return path.join(dir, ...segments);
}

afterEach(() => {
  logger.setLogFile(null);
  logger._setConsoleError(null);
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("operational log file", () => {
  test("is named under the temp directory, per user", () => {
    const file = logger.operationalLogFile();
    expect(file.startsWith(os.tmpdir())).toBe(true);
    expect(path.basename(file)).toBe("kibi-opencode.log");
  });

  test("error lines are appended with a time and the service name, and only once a file is set", () => {
    logger._setConsoleError(() => {});
    const file = tempFile("nested", "kibi.log");
    logger.error("before the file");
    logger.setLogFile(file);
    logger.error("first failure");
    logger.error("second failure");
    logger.setLogFile(null);
    logger.error("after the file");
    const lines = fs.readFileSync(file, "utf8").trimEnd().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(
      /^\d{4}-\d\d-\d\dT[\d:.]+Z \[kibi-opencode\] first failure$/,
    );
    expect(lines[1]).toEndWith("second failure");
  });

  test("advisory logging stays out of the file", () => {
    const file = tempFile("kibi.log");
    logger.setLogFile(file);
    logger.errorStructuredOnly("advisory");
    logger.warn("warning");
    logger.info("info");
    expect(fs.existsSync(file)).toBe(false);
  });

  test("an existing file past the size limit starts afresh, a small one is kept", () => {
    logger._setConsoleError(() => {});
    const file = tempFile("kibi.log");
    fs.writeFileSync(file, "old line\n");
    logger.setLogFile(file);
    logger.error("new line");
    expect(fs.readFileSync(file, "utf8")).toContain("old line");
    fs.writeFileSync(file, "x".repeat(300 * 1024));
    logger.setLogFile(file);
    logger.error("fresh start");
    const text = fs.readFileSync(file, "utf8");
    expect(text).not.toContain("xxxx");
    expect(text).toContain("fresh start");
  });

  test("a file that cannot be written leaves the console report alone", () => {
    const lines: string[] = [];
    logger._setConsoleError(
      (...args: unknown[]) => void lines.push(args.join(" ")),
    );
    const blocker = tempFile("blocker");
    fs.writeFileSync(blocker, "a file where a directory is needed");
    logger.setLogFile(path.join(blocker, "kibi.log"));
    expect(() => logger.error("still reported")).not.toThrow();
    expect(lines).toEqual(["[kibi-opencode] still reported"]);
  });

  test("is under a per-user directory, or a shared one where the host has no user id", () => {
    expect(logger.operationalLogFile()).toBe(
      path.join(
        os.tmpdir(),
        `kibi-opencode-${process.getuid?.()}`,
        "kibi-opencode.log",
      ),
    );
    const original = process.getuid;
    (process as { getuid?: unknown }).getuid = undefined;
    try {
      expect(logger.operationalLogFile()).toBe(
        path.join(os.tmpdir(), "kibi-opencode-user", "kibi-opencode.log"),
      );
    } finally {
      process.getuid = original;
    }
  });

  test("a file exactly at the size limit is kept", () => {
    logger._setConsoleError(() => {});
    const file = tempFile("kibi.log");
    fs.writeFileSync(file, "y".repeat(256 * 1024));
    logger.setLogFile(file);
    expect(fs.statSync(file).size).toBe(256 * 1024);
  });

  test("stopping the log touches no file, and an error with no file writes none", () => {
    logger._setConsoleError(() => {});
    const dirname = spyOn(path, "dirname");
    const mkdir = spyOn(fs, "mkdirSync");
    const append = spyOn(fs, "appendFileSync");
    try {
      logger.setLogFile(null);
      logger.error("nowhere to write");
      expect(dirname).not.toHaveBeenCalled();
      expect(mkdir).not.toHaveBeenCalled();
      expect(append).not.toHaveBeenCalled();
    } finally {
      dirname.mockRestore();
      mkdir.mockRestore();
      append.mockRestore();
    }
  });
});
