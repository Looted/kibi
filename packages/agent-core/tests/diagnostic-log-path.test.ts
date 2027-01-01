import {
  afterEach,
  describe,
  expect,
  setSystemTime,
  spyOn,
  test,
} from "bun:test";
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
  findDiagnosticUsageLog,
  resolveDiagnosticUsageLogPath,
} from "../src/diagnostic-log-path.js";

const source = path.resolve(import.meta.dir, "../src/diagnostic-log-path.ts");
const RUN_FILE = /^\d{8}T\d{6}Z-[A-Za-z0-9._-]{1,40}-[0-9a-f]{8}\.log$/;
const roots: string[] = [];
const savedTmpdir = process.env.TMPDIR;
const MARKERS = `kibi-diagnostic-runs-${
  process.getuid?.() ?? os.userInfo().username.replace(/[^A-Za-z0-9._-]/g, "-")
}`;

afterEach(() => {
  setSystemTime();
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
    const markers = path.join(tmp, MARKERS);
    const [marker] = fs.readdirSync(markers);
    fs.writeFileSync(path.join(markers, marker as string), "../../escape");
    const second = resolveElsewhere(workspace, env);
    expect(path.dirname(second)).toBe(folder);
    expect(path.basename(second)).toMatch(RUN_FILE);
    expect(second).not.toBe(first);
    // The next marker holds the new run, and no draft is left beside them.
    const key = (marker as string).replace(/\.0$/, "");
    expect(fs.readdirSync(markers).sort()).toEqual([`${key}.0`, `${key}.1`]);
    expect(resolveElsewhere(workspace, env)).toBe(second);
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

function markerKey(workspace: string, folder: string): string {
  return createHash("sha256")
    .update(`${workspace}\0${folder}`)
    .digest("hex")
    .slice(0, 16);
}

const HOUR = 60 * 60 * 1000;
const START = Date.parse("2026-03-01T12:00:00.000Z");
const HELD = "20260101T000000Z-app-0123abcd.log";

/** A checkout, its folder and its own marker directory, with the clock held. */
function session() {
  const workspace = temporary();
  const folder = temporary();
  process.env.TMPDIR = temporary();
  setSystemTime(new Date(START));
  const markers = path.join(os.tmpdir(), MARKERS);
  const key = markerKey(workspace, folder);
  const env = { KIBI_DIAGNOSTIC_DIR: folder };
  return {
    workspace,
    folder,
    markers,
    key,
    env,
    /** Write a marker last touched `idle` milliseconds ago. */
    marker(suffix: string, held: string, idle = 0): string {
      fs.mkdirSync(markers, { recursive: true, mode: 0o700 });
      const file = path.join(markers, `${key}.${suffix}`);
      fs.writeFileSync(file, held);
      const used = new Date(START - idle);
      fs.utimesSync(file, used, used);
      return file;
    },
    write: () => path.basename(resolveDiagnosticUsageLogPath(workspace, env)),
    read: () => findDiagnosticUsageLog(workspace, env),
  };
}

describe("a run that sits idle", () => {
  test("is over after six hours, and not before", () => {
    const run = session();
    run.marker("0", HELD, 6 * HOUR);
    expect(run.write()).toBe(HELD);
    run.marker("0", HELD, 6 * HOUR + 1);
    const next = run.write();
    expect(next).toMatch(RUN_FILE);
    expect(next.startsWith("20260301T120000Z-")).toBe(true);
    expect(
      fs.readFileSync(path.join(run.markers, `${run.key}.1`), "utf8"),
    ).toBe(next);
    // The same process follows the new run.
    expect(run.write()).toBe(next);
  });

  test("is not over while it keeps logging", () => {
    const run = session();
    const marker = run.marker("0", HELD, 5 * HOUR);
    expect(run.write()).toBe(HELD);
    expect(fs.statSync(marker).mtimeMs).toBe(START);
    setSystemTime(new Date(START + 5 * HOUR));
    expect(run.write()).toBe(HELD);
    setSystemTime(new Date(START + 12 * HOUR));
    expect(run.write()).not.toBe(HELD);
  });

  test("is still joined when its marker cannot be touched", () => {
    const run = session();
    run.marker("0", HELD);
    const touch = spyOn(fs, "utimesSync").mockImplementation(() => {
      throw new Error("EPERM");
    });
    try {
      expect(run.write()).toBe(HELD);
      expect(touch).toHaveBeenCalled();
    } finally {
      touch.mockRestore();
    }
  });

  test("is followed by the run of the highest numbered marker", () => {
    const run = session();
    const latest = "20260202T000000Z-app-89abcdef.log";
    run.marker("9", HELD);
    run.marker("10", latest);
    // Neither drafts nor other checkouts' markers are numbered markers.
    for (const suffix of ["11.1234.abcd", "12x", "x13"]) {
      run.marker(suffix, HELD);
    }
    fs.writeFileSync(path.join(run.markers, `${"0".repeat(16)}.99`), HELD);
    expect(run.write()).toBe(latest);
  });

  test("ends for a process that has no temporary directory too", () => {
    const blocked = path.join(temporary(), "file");
    fs.writeFileSync(blocked, "");
    const run = session();
    process.env.TMPDIR = blocked;
    const first = run.write();
    setSystemTime(new Date(START + 6 * HOUR));
    expect(run.write()).toBe(first);
    // Idle time counts from that row, not from the first one.
    setSystemTime(new Date(START + 12 * HOUR));
    expect(run.write()).toBe(first);
    setSystemTime(new Date(START + 18 * HOUR + 1));
    const next = run.write();
    expect(next).not.toBe(first);
    expect(run.write()).toBe(next);
  });

  test("keeps its name when the temporary directory stops working", () => {
    const blocked = path.join(temporary(), "file");
    fs.writeFileSync(blocked, "");
    const run = session();
    const first = run.write();
    process.env.TMPDIR = blocked;
    expect(run.write()).toBe(first);
  });
});

describe("reading the log back", () => {
  const OWN = (workspace: string, time: string, hex = "0123abcd") =>
    `${time}-${path.basename(workspace)}-${hex}.log`;

  test("is .kb/usage.log without KIBI_DIAGNOSTIC_DIR", () => {
    const workspace = temporary();
    const plain = path.join(workspace, ".kb", "usage.log");
    expect(findDiagnosticUsageLog(workspace, {})).toStrictEqual({
      file: plain,
      place: plain,
    });
  });

  test("reads this process's environment by default", () => {
    const run = session();
    const saved = process.env.KIBI_DIAGNOSTIC_DIR;
    process.env.KIBI_DIAGNOSTIC_DIR = run.folder;
    try {
      expect(findDiagnosticUsageLog(run.workspace).place).toBe(run.folder);
    } finally {
      if (saved === undefined)
        Reflect.deleteProperty(process.env, "KIBI_DIAGNOSTIC_DIR");
      else process.env.KIBI_DIAGNOSTIC_DIR = saved;
    }
  });

  test("starts no run and creates nothing", () => {
    const run = session();
    const absent = path.join(run.folder, "absent");
    // No folder yet: writers could not have used it, so the workspace log.
    const plain = path.join(run.workspace, ".kb", "usage.log");
    expect(
      findDiagnosticUsageLog(run.workspace, { KIBI_DIAGNOSTIC_DIR: absent }),
    ).toStrictEqual({ file: plain, place: plain });
    expect(run.read()).toStrictEqual({ file: undefined, place: run.folder });
    expect(fs.existsSync(absent)).toBe(false);
    expect(fs.existsSync(run.markers)).toBe(false);
    expect(fs.readdirSync(run.folder)).toEqual([]);
  });

  test("is the live run's file, and does not extend the run", () => {
    const run = session();
    const marker = run.marker("0", HELD, HOUR);
    const newer = OWN(run.workspace, "20260201T000000Z");
    fs.writeFileSync(path.join(run.folder, newer), "");
    const file = path.join(run.folder, HELD);
    expect(run.read()).toStrictEqual({ file, place: file });
    expect(fs.statSync(marker).mtimeMs).toBe(START - HOUR);
    expect(fs.readdirSync(run.markers)).toEqual([`${run.key}.0`]);
  });

  test("is else the newest file of this checkout's name", () => {
    const run = session();
    run.marker("0", HELD, 7 * HOUR);
    const newest = OWN(run.workspace, "20260201T000000Z", "00000000");
    for (const name of [
      OWN(run.workspace, "20250101T000000Z"),
      OWN(run.workspace, "20260101T000000Z", "ffffffff"),
      newest,
      // Another checkout's runs, and files that are no run files.
      `20260301T000000Z-my-${path.basename(run.workspace)}-0123abcd.log`,
      `20260301T000000Z-${path.basename(run.workspace)}-x-0123abcd.log`,
      `z0260301T000000Z-${path.basename(run.workspace)}-0123abcd.log`,
    ]) {
      fs.writeFileSync(path.join(run.folder, name), "");
    }
    const file = path.join(run.folder, newest);
    expect(run.read()).toStrictEqual({ file, place: file });
    // Whatever order the folder is listed in.
    const listed = fs.readdirSync(run.folder).sort().reverse();
    const list = spyOn(fs, "readdirSync").mockImplementation((() => [
      ...listed,
    ]) as unknown as typeof fs.readdirSync);
    try {
      expect(run.read().file).toBe(file);
    } finally {
      list.mockRestore();
    }
  });

  test("is .kb/usage.log when no row could be written to the folder", () => {
    const workspace = temporary();
    const blocked = path.join(workspace, "file");
    fs.writeFileSync(blocked, "");
    const plain = path.join(workspace, ".kb", "usage.log");
    for (const folder of [
      blocked,
      path.join(blocked, "logs"),
      path.join(workspace, "missing", "logs"),
    ]) {
      expect(
        findDiagnosticUsageLog(workspace, { KIBI_DIAGNOSTIC_DIR: folder }),
      ).toStrictEqual({ file: plain, place: plain });
    }
  });

  test("names a folder it cannot list", () => {
    const run = session();
    const list = spyOn(fs, "readdirSync").mockImplementation(() => {
      throw new Error("EACCES");
    });
    try {
      expect(run.read()).toStrictEqual({ file: undefined, place: run.folder });
    } finally {
      list.mockRestore();
    }
  });
});

describe("a run another process already started", () => {
  const started = (held: string, after: readonly string[] = ["0"]) => {
    const workspace = temporary();
    const folder = temporary();
    process.env.TMPDIR = temporary();
    const markers = path.join(os.tmpdir(), MARKERS);
    fs.mkdirSync(markers, { mode: 0o700 });
    const key = markerKey(workspace, folder);
    fs.writeFileSync(path.join(markers, `${key}.0`), held);
    const file = resolveDiagnosticUsageLogPath(workspace, {
      KIBI_DIAGNOSTIC_DIR: folder,
    });
    expect(fs.readdirSync(markers).sort()).toEqual(
      after.map((generation) => `${key}.${generation}`),
    );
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
      const { folder, file } = started(held, ["0", "1"]);
      expect(path.dirname(file)).toBe(folder);
      expect(path.basename(file)).toMatch(RUN_FILE);
      expect(path.basename(file)).not.toBe(held);
    }
  });

  /** Another process publishes `held` just before this one links its draft. */
  const beaten = (held: string) => {
    const run = session();
    // The draft disappears before the link fails, as a temporary directory
    // being cleared would make it.
    const link = spyOn(fs, "linkSync").mockImplementation((draft, marker) => {
      fs.writeFileSync(marker, held);
      fs.rmSync(draft);
      throw new Error("EEXIST");
    });
    try {
      return run.write();
    } finally {
      link.mockRestore();
    }
  };

  test("is joined when it wins the race for the marker", () => {
    expect(beaten(HELD)).toBe(HELD);
  });

  test("is not joined when the winner's marker names no run file", () => {
    const name = beaten("../../elsewhere.log");
    expect(name).toMatch(RUN_FILE);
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
    const markers = path.join(os.tmpdir(), MARKERS);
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

describe("the marker folder", () => {
  /** A run whose marker names `HELD`, which only a trusted folder hands on. */
  const planted = () => {
    const run = session();
    run.marker("0", HELD);
    return run;
  };

  /** What a run does with a folder it does not trust. */
  function expectOwnRun(run: ReturnType<typeof session>): void {
    const before = fs.readdirSync(run.markers);
    const newest = `20260201T000000Z-${path.basename(run.workspace)}-0123abcd.log`;
    fs.writeFileSync(path.join(run.folder, newest), "");
    // Readers see no live run, so the newest file in the folder.
    expect(run.read().file).toBe(path.join(run.folder, newest));
    const own = run.write();
    expect(own).toMatch(RUN_FILE);
    expect(own).not.toBe(HELD);
    expect(run.write()).toBe(own);
    expect(fs.readdirSync(run.markers)).toEqual(before);
  }

  /** `lstat` of the marker folder, reporting what `change` says instead. */
  function reporting(markers: string, change: Partial<fs.Stats>) {
    const lstat = fs.lstatSync;
    return spyOn(fs, "lstatSync").mockImplementation(((target: string) => {
      const stat = lstat(target);
      return target === markers ? Object.assign(stat, change) : stat;
    }) as typeof fs.lstatSync);
  }

  /** As on Windows: no uid, and a user name to stand in for it. */
  function withoutUid(username: string, body: () => void): void {
    const { getuid } = process;
    const info = os.userInfo();
    const user = spyOn(os, "userInfo").mockImplementation((() => ({
      ...info,
      username,
    })) as typeof os.userInfo);
    process.getuid = undefined;
    try {
      body();
    } finally {
      process.getuid = getuid;
      user.mockRestore();
    }
  }

  test("is the user's own, made closed to everyone else", () => {
    const run = session();
    const mkdir = spyOn(fs, "mkdirSync");
    try {
      run.write();
      expect(mkdir).toHaveBeenCalledWith(run.markers, {
        recursive: true,
        mode: 0o700,
      });
    } finally {
      mkdir.mockRestore();
    }
    expect(path.basename(run.markers)).toBe(
      `kibi-diagnostic-runs-${process.getuid?.()}`,
    );
    expect(fs.statSync(run.markers).mode & 0o777).toBe(0o700);
  });

  test("is not trusted as a link to a folder", () => {
    const run = session();
    const elsewhere = temporary();
    fs.symlinkSync(elsewhere, run.markers);
    run.marker("0", HELD);
    expectOwnRun(run);
  });

  test("is not trusted when it is a link that reads as closed", () => {
    const run = planted();
    const lstat = reporting(run.markers, { isDirectory: () => false });
    try {
      expectOwnRun(run);
    } finally {
      lstat.mockRestore();
    }
  });

  test("is not trusted when another user owns it", () => {
    const run = planted();
    const lstat = reporting(run.markers, {
      uid: (process.getuid?.() ?? 0) + 1,
    });
    try {
      expectOwnRun(run);
    } finally {
      lstat.mockRestore();
    }
  });

  test("is not trusted when the group or others can use it", () => {
    for (const mode of [0o710, 0o720, 0o740, 0o701, 0o702, 0o704]) {
      const run = planted();
      fs.chmodSync(run.markers, mode);
      expectOwnRun(run);
    }
  });

  test("is named after the user where there are no uids", () => {
    withoutUid("DOMAIN\\some user", () => {
      const run = session();
      const markers = path.join(
        os.tmpdir(),
        "kibi-diagnostic-runs-DOMAIN-some-user",
      );
      const name = run.write();
      expect(fs.readdirSync(markers)).toHaveLength(1);
      // There are no owner or mode bits to judge it by.
      fs.chmodSync(markers, 0o755);
      expect(run.write()).toBe(name);
      expect(run.read().file).toBe(path.join(run.folder, name));
      expect(fs.readdirSync(markers)).toHaveLength(1);
    });
  });

  test("is not trusted as a link where there are no uids either", () => {
    withoutUid("someone", () => {
      const run = session();
      const markers = path.join(os.tmpdir(), "kibi-diagnostic-runs-someone");
      fs.symlinkSync(temporary(), markers);
      fs.writeFileSync(path.join(markers, `${run.key}.0`), HELD);
      expect(run.write()).not.toBe(HELD);
    });
  });
});
