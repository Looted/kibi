/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const MAX_SESSION_PATHS = 512;
const LOCK_STALE_MS = 10_000;
const LOCK_RETRY_MS = 15;
const LOCK_MAX_WAIT_MS = 2_000;

export interface SessionStateSnapshot {
  readonly version: 1;
  readonly workspaceRoot: string;
  readonly sessionId: string;
  readonly updatedAt: string;
  readonly readFiles: readonly string[];
  readonly editedFiles: readonly string[];
  readonly impactCheckedPaths: readonly string[];
  readonly remindedPaths: readonly string[];
  /** Tracked files already gone when the running shell command started. */
  readonly deletedBefore?: readonly string[];
}

export interface SessionStateStoreOptions {
  readonly baseDir?: string;
  readonly workspaceRoot: string;
  readonly sessionId: string;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * The spelling of a workspace path that keys its hook state. Windows ignores
 * the case of a drive letter, so `c:\x` and `C:\x` share one state there.
 */
export function stateKeyPath(
  workspaceRoot: string,
  platform: NodeJS.Platform = process.platform,
): string {
  return platform === "win32"
    ? workspaceRoot.replace(/^[a-z]:/, (drive) => drive.toUpperCase())
    : workspaceRoot;
}

/** One base per user: a shared temp directory would lock out every other UID. */
export function defaultStateBaseDir(): string {
  return path.join(
    os.tmpdir(),
    `kibi-agent-state-${process.getuid?.() ?? "user"}`,
  );
}

/**
 * Create a private `0o700` directory and verify via `lstatSync` that it is a
 * real directory (not a symlink) owned by the current UID on POSIX.
 */
export function ensureSecureStateDirectory(dirPath: string): void {
  const resolved = path.resolve(dirPath);
  fs.mkdirSync(resolved, { recursive: true, mode: 0o700 });
  const stat = fs.lstatSync(resolved);
  // lstat reports a symlink as such, so a link to a directory fails here too.
  if (!stat.isDirectory()) {
    throw new Error(
      `Refusing to use insecure session state path (not a real directory): ${resolved}`,
    );
  }
  // Windows has no getuid and no owner to compare.
  const uid = process.getuid?.();
  if (uid !== undefined && stat.uid !== uid) {
    throw new Error(
      `Refusing to use session state directory owned by another UID: ${resolved}`,
    );
  }
  try {
    fs.chmodSync(resolved, 0o700);
  } catch {
    // Best-effort tightening when already owned by current user.
  }
}

function boundedAppend(
  existing: readonly string[],
  item: string,
  limit: number,
): string[] {
  const filtered = existing.filter((entry) => entry !== item);
  filtered.push(item);
  return filtered.slice(-limit);
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === "string")
    : [];
}

function sleepSync(ms: number): void {
  const shared = new SharedArrayBuffer(4);
  const view = new Int32Array(shared);
  Atomics.wait(view, 0, 0, ms);
}

export interface SessionStateStore {
  readonly workspaceRoot: string;
  readonly sessionId: string;
  readonly sessionsDir: string;
  readonly statePath: string;
  readonly lockPath: string;
  read(): SessionStateSnapshot;
  update(
    mutator: (current: SessionStateSnapshot) => SessionStateSnapshot,
  ): SessionStateSnapshot;
  recordRead(relativePath: string): SessionStateSnapshot;
  recordEdit(relativePath: string): SessionStateSnapshot;
  recordImpactCheck(relativePaths: readonly string[]): SessionStateSnapshot;
  getUncheckedEdits(): readonly string[];
  /**
   * Up to `limit` of the unchecked edits not yet reminded about, marked as
   * reminded, and how many there are in all. The rest stay to be reminded.
   */
  claimUncheckedReminders(limit: number): {
    readonly files: readonly string[];
    readonly total: number;
  };
}

/**
 * Create a race-free, symlink-safe `<workspaceHash>/sessions/<sessionHash>.json`
 * store with atomic rename writes and bounded state compaction.
 */
export function createSessionStateStore(
  options: SessionStateStoreOptions,
): SessionStateStore {
  const workspaceRoot = path.resolve(options.workspaceRoot);
  const sessionId = options.sessionId.trim() || "default";
  const baseDir = path.resolve(options.baseDir ?? defaultStateBaseDir());
  const workspaceHash = sha256Hex(stateKeyPath(workspaceRoot)).slice(0, 24);
  const sessionHash = sha256Hex(sessionId).slice(0, 24);
  const workspaceDir = path.join(baseDir, workspaceHash);
  const sessionsDir = path.join(workspaceDir, "sessions");
  const statePath = path.join(sessionsDir, `${sessionHash}.json`);
  const lockPath = path.join(sessionsDir, `${sessionHash}.lock`);

  const emptySnapshot = (): SessionStateSnapshot => ({
    version: 1,
    workspaceRoot,
    sessionId,
    updatedAt: new Date(0).toISOString(),
    readFiles: [],
    editedFiles: [],
    impactCheckedPaths: [],
    remindedPaths: [],
  });

  // Every level is checked: whoever owns a parent can swap what is below it.
  const secureDirectories = (): void => {
    ensureSecureStateDirectory(baseDir);
    ensureSecureStateDirectory(workspaceDir);
    ensureSecureStateDirectory(sessionsDir);
  };

  const isStale = (stat: fs.Stats): boolean =>
    Date.now() - stat.mtimeMs > LOCK_STALE_MS;

  // Whoever saw a stale lock first claims that very lock by creating a file
  // named after it, then looks again: a lock taken since has another identity
  // and is left alone.
  const tryBreakStaleLock = (): void => {
    try {
      const stale = fs.lstatSync(lockPath);
      if (!isStale(stale)) return;
      const claim = `${lockPath}.${stale.ino}-${stale.mtimeMs}.break`;
      try {
        fs.closeSync(fs.openSync(claim, "wx", 0o600));
      } catch {
        // Another process is breaking it, or died doing so.
        if (isStale(fs.lstatSync(claim))) fs.unlinkSync(claim);
        return;
      }
      try {
        const current = fs.lstatSync(lockPath);
        if (current.ino === stale.ino && current.mtimeMs === stale.mtimeMs) {
          fs.unlinkSync(lockPath);
        }
      } finally {
        fs.unlinkSync(claim);
      }
    } catch {
      // Lock or claim disappeared concurrently.
    }
  };

  const withLock = <T>(fn: () => T): T => {
    const deadline = Date.now() + LOCK_MAX_WAIT_MS;
    let lockFd: number | null = null;
    while (lockFd === null) {
      try {
        lockFd = fs.openSync(
          lockPath,
          fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY,
          0o600,
        );
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code !== "EEXIST") throw err;
        tryBreakStaleLock();
        if (Date.now() >= deadline) {
          throw new Error(
            `Timed out acquiring session state lock: ${lockPath}`,
          );
        }
        sleepSync(LOCK_RETRY_MS);
      }
    }
    try {
      return fn();
    } finally {
      try {
        fs.closeSync(lockFd);
      } catch {
        // Ignore close errors.
      }
      try {
        fs.unlinkSync(lockPath);
      } catch {
        // Ignore unlink errors if already removed.
      }
    }
  };

  const writeAtomic = (snapshot: SessionStateSnapshot): void => {
    const tmpPath = `${statePath}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmpPath, `${JSON.stringify(snapshot, null, 2)}\n`, {
      mode: 0o600,
    });
    fs.renameSync(tmpPath, statePath);
  };

  const read = (): SessionStateSnapshot => {
    if (!fs.existsSync(statePath)) {
      return emptySnapshot();
    }
    secureDirectories();
    const stat = fs.lstatSync(statePath);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error(
        `Refusing to read non-regular session state file: ${statePath}`,
      );
    }
    try {
      const parsed = JSON.parse(
        fs.readFileSync(statePath, "utf8"),
      ) as Partial<SessionStateSnapshot>;
      return {
        version: 1,
        workspaceRoot,
        sessionId,
        updatedAt:
          typeof parsed.updatedAt === "string"
            ? parsed.updatedAt
            : new Date().toISOString(),
        readFiles: strings(parsed.readFiles),
        editedFiles: strings(parsed.editedFiles),
        impactCheckedPaths: strings(parsed.impactCheckedPaths),
        remindedPaths: strings(parsed.remindedPaths),
        ...(parsed.deletedBefore
          ? { deletedBefore: strings(parsed.deletedBefore) }
          : {}),
      };
    } catch {
      return emptySnapshot();
    }
  };

  const update = (
    mutator: (current: SessionStateSnapshot) => SessionStateSnapshot,
  ): SessionStateSnapshot => {
    secureDirectories();
    return withLock(() => {
      const current = read();
      const next: SessionStateSnapshot = {
        ...mutator(current),
        version: 1,
        workspaceRoot,
        sessionId,
        updatedAt: new Date().toISOString(),
      };
      writeAtomic(next);
      return next;
    });
  };

  return {
    workspaceRoot,
    sessionId,
    sessionsDir,
    statePath,
    lockPath,
    read,
    update,
    recordRead(relativePath: string): SessionStateSnapshot {
      return update((current) => ({
        ...current,
        readFiles: boundedAppend(
          current.readFiles,
          relativePath,
          MAX_SESSION_PATHS,
        ),
      }));
    },
    recordEdit(relativePath: string): SessionStateSnapshot {
      return update((current) => ({
        ...current,
        editedFiles: boundedAppend(
          current.editedFiles,
          relativePath,
          MAX_SESSION_PATHS,
        ),
        impactCheckedPaths: current.impactCheckedPaths.filter(
          (checked) => checked !== relativePath,
        ),
        remindedPaths: current.remindedPaths.filter(
          (reminded) => reminded !== relativePath,
        ),
      }));
    },
    recordImpactCheck(relativePaths: readonly string[]): SessionStateSnapshot {
      return update((current) => {
        let nextChecked = [...current.impactCheckedPaths];
        for (const rel of relativePaths) {
          nextChecked = boundedAppend(nextChecked, rel, MAX_SESSION_PATHS);
        }
        return {
          ...current,
          impactCheckedPaths: nextChecked,
        };
      });
    },
    getUncheckedEdits(): readonly string[] {
      const state = read();
      const checked = new Set(state.impactCheckedPaths);
      return state.editedFiles.filter((file) => !checked.has(file));
    },
    claimUncheckedReminders(limit: number) {
      let claimed: string[] = [];
      let total = 0;
      // A session that edited nothing needs no write.
      if (read().editedFiles.length === 0) return { files: claimed, total };
      update((current) => {
        const settled = new Set([
          ...current.impactCheckedPaths,
          ...current.remindedPaths,
        ]);
        const unreminded = current.editedFiles.filter(
          (file) => !settled.has(file),
        );
        total = unreminded.length;
        claimed = unreminded.slice(0, limit);
        let reminded = [...current.remindedPaths];
        for (const file of claimed) {
          reminded = boundedAppend(reminded, file, MAX_SESSION_PATHS);
        }
        return { ...current, remindedPaths: reminded };
      });
      return { files: claimed, total };
    },
  };
}
