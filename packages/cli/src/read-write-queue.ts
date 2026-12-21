/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/** What a task needs: reads run side by side, a write runs alone. */
export type TaskKind = "read" | "write";

type Entry = {
  readonly kind: TaskKind;
  readonly start: () => void;
};

/**
 * A first-in-first-out read/write lock for asynchronous tasks.
 *
 * Tasks start in the order they were submitted. A read starts when no write
 * runs and fewer than `maxReaders` reads run; a write starts when nothing
 * runs. A write that waits holds back every task submitted after it, so a
 * stream of reads cannot starve it, and a read never overtakes the write
 * submitted before it. Each read gets the lowest free slot number, which the
 * owner can map to one connection.
 */
export class ReadWriteQueue {
  private readonly waiting: Entry[] = [];
  private readonly usedSlots = new Set<number>();
  private writing = false;

  constructor(private readonly maxReaders: number) {
    if (!Number.isInteger(maxReaders) || maxReaders < 1) {
      throw new RangeError("maxReaders must be a positive integer");
    }
  }

  /** The number of reads that run now. */
  get activeReads(): number {
    return this.usedSlots.size;
  }

  /** True while a write runs. */
  get activeWrite(): boolean {
    return this.writing;
  }

  /** The number of tasks that wait to start. */
  get queued(): number {
    return this.waiting.length;
  }

  /**
   * Run `task` once the lock admits it. `slot` is the read slot the task
   * holds (0 for a write). The returned promise settles as the task does.
   */
  run<T>(kind: TaskKind, task: (slot: number) => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.waiting.push({
        kind,
        start: () => {
          const slot = kind === "read" ? this.claimSlot() : 0;
          if (kind === "write") this.writing = true;
          let running: Promise<T>;
          try {
            running = task(slot);
          } catch (error) {
            running = Promise.reject(error);
          }
          running.then(resolve, reject).finally(() => {
            if (kind === "write") this.writing = false;
            else this.usedSlots.delete(slot);
            this.admit();
          });
        },
      });
      this.admit();
    });
  }

  private claimSlot(): number {
    let slot = 0;
    while (this.usedSlots.has(slot)) slot += 1;
    this.usedSlots.add(slot);
    return slot;
  }

  private admit(): void {
    for (;;) {
      const next = this.waiting[0];
      if (next === undefined || this.writing) return;
      if (next.kind === "write") {
        if (this.usedSlots.size > 0) return;
      } else if (this.usedSlots.size >= this.maxReaders) {
        return;
      }
      this.waiting.shift();
      next.start();
    }
  }
}
