import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  appendDiagnosticLine,
  diagnosticDirectory,
  diagnosticRunFields,
  diagnosticRunId,
  diagnosticRunKind,
  resolveDiagnosticUsageLogPath,
} from "../src/diagnostic-log-path.js";

const source = path.resolve(import.meta.dir, "../src/diagnostic-log-path.ts");
const RUN_FILE = /^\d{8}T\d{6}Z-[A-Za-z0-9._-]{1,40}-[0-9a-f]{8}\.log$/;
const roots: string[] = [];
const savedTmpdir = process.env.TMPDIR;

afterEach(() => {
  if (savedTmpdir === undefined) Reflect.deleteProperty(process.env, "TMPDIR");
  else process.env.TMPDIR = savedTmpdir;
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function temporary(prefix = "kibi-diag-path-"): string {
  const directory = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), prefix)),
  );
  roots.push(directory);
  return directory;
}

/** The path another process of the same machine session resolves. */
function resolveElsewhere(
  workspace: string,
  env: Record<string, string>,
): string {
  const script = `import { resolveDiagnosticUsageLogPath } from ${JSON.stringify(source)};
process.stdout.write(resolveDiagnosticUsageLogPath(${JSON.stringify(workspace)}));`;
  const child = spawnSync(process.execPath, ["-e", script], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  expect(child.stderr).toBe("");
  return child.stdout;
}

describe("diagnostic log path", () => {
  test("stays .kb/usage.log without KIBI_DIAGNOSTIC_DIR", () => {
    const workspace = temporary();
    for (const env of [{}, { KIBI_DIAGNOSTIC_DIR: "  " }]) {
      expect(resolveDiagnosticUsageLogPath(workspace, env)).toBe(
        path.join(workspace, ".kb", "usage.log"),
      );
      expect(diagnosticDirectory(env)).toBeUndefined();
      expect(diagnosticRunId(workspace, env)).toBeUndefined();
      expect(diagnosticRunFields(workspace, env)).toStrictEqual({
        run_kind: "normal",
      });
    }
    expect(fs.readdirSync(workspace)).toEqual([]);
  });

  test("names one file per run, which every process of the run finds", () => {
    const workspace = temporary("kibi check out-");
    fs.mkdirSync(path.join(workspace, ".git"));
    fs.mkdirSync(path.join(workspace, "src"));
    const folder = path.join(temporary(), "nested", "logs");
    const env = { KIBI_DIAGNOSTIC_DIR: folder };

    const file = resolveDiagnosticUsageLogPath(workspace, env);
    expect(path.dirname(file)).toBe(folder);
    expect(path.basename(file)).toMatch(RUN_FILE);
    expect(path.basename(file)).toContain("-kibi-check-out-");
    expect(fs.existsSync(folder)).toBe(true);
    // A later call, a call from a subdirectory and another process agree.
    expect(resolveDiagnosticUsageLogPath(workspace, env)).toBe(file);
    expect(
      resolveDiagnosticUsageLogPath(path.join(workspace, "src"), env),
    ).toBe(file);
    expect(resolveElsewhere(workspace, env)).toBe(file);
    expect(diagnosticRunFields(workspace, env)).toStrictEqual({
      run_kind: "normal",
      run_id: path.basename(file, ".log"),
    });
  });

  test("gives another checkout or folder another file", () => {
    const first = temporary();
    const second = temporary();
    const folder = temporary();
    const names = [
      resolveDiagnosticUsageLogPath(first, { KIBI_DIAGNOSTIC_DIR: folder }),
      resolveDiagnosticUsageLogPath(second, { KIBI_DIAGNOSTIC_DIR: folder }),
      resolveDiagnosticUsageLogPath(first, {
        KIBI_DIAGNOSTIC_DIR: path.join(folder, "other"),
      }),
    ];
    expect(new Set(names).size).toBe(3);
  });

  test("reads a relative folder from the checkout", () => {
    const workspace = temporary();
    const file = resolveDiagnosticUsageLogPath(workspace, {
      KIBI_DIAGNOSTIC_DIR: "logs",
    });
    expect(path.dirname(file)).toBe(path.join(workspace, "logs"));
  });

  test("takes a workspace that does not exist yet as it is named", () => {
    const parent = temporary();
    const file = resolveDiagnosticUsageLogPath(path.join(parent, "absent"), {
      KIBI_DIAGNOSTIC_DIR: path.join(parent, "logs"),
    });
    expect(path.basename(file)).toContain("-absent-");
  });

  test("does not follow a marker that is not a run file name", () => {
    const tmp = temporary();
    const workspace = temporary();
    const folder = temporary();
    const env = { KIBI_DIAGNOSTIC_DIR: folder, TMPDIR: tmp };
    const first = resolveElsewhere(workspace, env);
    const markers = path.join(tmp, "kibi-diagnostic-runs");
    const [marker] = fs.readdirSync(markers);
    fs.writeFileSync(path.join(markers, marker as string), "../../escape");
    const second = resolveElsewhere(workspace, env);
    expect(path.dirname(second)).toBe(folder);
    expect(path.basename(second)).toMatch(RUN_FILE);
    expect(second).not.toBe(first);
    // No draft is left beside the marker.
    expect(fs.readdirSync(markers)).toEqual([marker as string]);
  });

  test("falls back to a per-process run without a usable temporary directory", () => {
    const blocked = path.join(temporary(), "file");
    fs.writeFileSync(blocked, "");
    process.env.TMPDIR = blocked;
    const workspace = path.join(path.dirname(blocked), "ws");
    const env = { KIBI_DIAGNOSTIC_DIR: path.join(path.dirname(blocked), "l") };
    const file = resolveDiagnosticUsageLogPath(workspace, env);
    expect(path.basename(file)).toMatch(RUN_FILE);
    expect(resolveDiagnosticUsageLogPath(workspace, env)).toBe(file);
  });

  test("keeps the rows in the workspace when the folder cannot be created", () => {
    const workspace = temporary();
    const blocked = path.join(workspace, "file");
    fs.writeFileSync(blocked, "");
    expect(
      resolveDiagnosticUsageLogPath(workspace, {
        KIBI_DIAGNOSTIC_DIR: path.join(blocked, "logs"),
      }),
    ).toBe(path.join(workspace, ".kb", "usage.log"));
  });

  test("drops a row a configured folder refuses, and only then", () => {
    const workspace = temporary();
    const file = path.join(workspace, "made", "run.log");
    appendDiagnosticLine(file, "a\n", {});
    expect(fs.readFileSync(file, "utf8")).toBe("a\n");
    // The folder being there already is no failure.
    appendDiagnosticLine(file, "again\n", {});
    expect(fs.readFileSync(file, "utf8")).toBe("a\nagain\n");
    // A directory where the file should be refuses the write.
    const directory = path.join(workspace, "made");
    expect(() => appendDiagnosticLine(directory, "b\n", {})).toThrow();
    expect(() =>
      appendDiagnosticLine(directory, "b\n", { KIBI_DIAGNOSTIC_DIR: "x" }),
    ).not.toThrow();
  });

  test("reads the run kind, trimmed, and says normal without one", () => {
    expect(diagnosticRunKind({ KIBI_DIAGNOSTIC_RUN_KIND: " eval " })).toBe(
      "eval",
    );
    expect(diagnosticRunKind({ KIBI_DIAGNOSTIC_RUN_KIND: " " })).toBe("normal");
    expect(diagnosticRunKind({})).toBe("normal");
  });
});

describe("a run another process already started", () => {
  const started = (held: string) => {
    const workspace = temporary();
    const folder = temporary();
    process.env.TMPDIR = temporary();
    const markers = path.join(os.tmpdir(), "kibi-diagnostic-runs");
    fs.mkdirSync(markers);
    const key = createHash("sha256")
      .update(`${workspace}\0${folder}`)
      .digest("hex")
      .slice(0, 16);
    fs.writeFileSync(path.join(markers, key), held);
    const file = resolveDiagnosticUsageLogPath(workspace, {
      KIBI_DIAGNOSTIC_DIR: folder,
    });
    expect(fs.readdirSync(markers)).toEqual([key]);
    return { folder, file };
  };

  test("is joined by the name its marker holds", () => {
    const held = "20260101T000000Z-app-0123abcd.log";
    const { folder, file } = started(held);
    expect(file).toBe(path.join(folder, held));
  });

  test("is not joined by a marker that names anything else", () => {
    for (const held of [
      "../../elsewhere.log",
      "x20260101T000000Z-app-0123abcd.log",
      "20260101T000000Z-app-0123abcd.log.bak",
    ]) {
      const { folder, file } = started(held);
      expect(path.dirname(file)).toBe(folder);
      expect(path.basename(file)).toMatch(RUN_FILE);
      expect(path.basename(file)).not.toBe(held);
    }
  });

  test("is joined although its own draft is already gone", () => {
    const held = "20260101T000000Z-app-0123abcd.log";
    // The draft disappears before the link fails, as a temporary directory
    // being cleared would make it.
    const link = spyOn(fs, "linkSync").mockImplementation((draft) => {
      fs.rmSync(draft);
      throw new Error("EEXIST");
    });
    try {
      const { folder, file } = started(held);
      expect(file).toBe(path.join(folder, held));
    } finally {
      link.mockRestore();
    }
  });
});

describe("a new run", () => {
  test("keeps forty characters of the checkout's name", () => {
    const workspace = path.join(temporary(), "a".repeat(60));
    fs.mkdirSync(workspace);
    const file = resolveDiagnosticUsageLogPath(workspace, {
      KIBI_DIAGNOSTIC_DIR: temporary(),
    });
    expect(path.basename(file)).toMatch(/Z-a{40}-[0-9a-f]{8}\.log$/);
  });

  test("publishes no marker over a draft that is already there", () => {
    process.env.TMPDIR = temporary();
    const markers = path.join(os.tmpdir(), "kibi-diagnostic-runs");
    const write = fs.writeFileSync;
    const drafts: string[] = [];
    const spy = spyOn(fs, "writeFileSync").mockImplementation(((
      ...args: Parameters<typeof fs.writeFileSync>
    ) => {
      const [target] = args;
      drafts.push(path.basename(String(target)));
      write(target, "held by someone else");
      write(...args);
    }) as typeof fs.writeFileSync);
    let file: string;
    try {
      file = resolveDiagnosticUsageLogPath(temporary(), {
        KIBI_DIAGNOSTIC_DIR: temporary(),
      });
    } finally {
      spy.mockRestore();
    }
    expect(path.basename(file)).toMatch(RUN_FILE);
    // The other writer's file is neither overwritten nor linked as the marker.
    expect(fs.readdirSync(markers)).toEqual(drafts);
    expect(fs.readFileSync(path.join(markers, drafts[0] ?? ""), "utf8")).toBe(
      "held by someone else",
    );
  });
});
