/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

export type BoundedQueryCacheOptions<V> = Readonly<{
  readonly maxEntries?: number;
  readonly maxEntryBytes?: number;
  readonly maxTotalBytes?: number;
  readonly measureBytes?: (key: string, value: V) => number;
}>;

const DEFAULT_MAX_ENTRIES = 256;
const DEFAULT_MAX_ENTRY_BYTES = 8 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 32 * 1024 * 1024;

export function estimateQueryEntryBytes(key: string, value: unknown): number {
  return (
    Buffer.byteLength(key, "utf8") +
    Buffer.byteLength(JSON.stringify(value), "utf8")
  );
}

type CacheEntry<V> = Readonly<{
  readonly value: V;
  readonly bytes: number;
}>;

/**
 * Deterministic LRU query cache bounded by entry count, single-entry byte size,
 * and aggregate byte footprint.
 */
export class BoundedQueryCache<V> {
  private readonly entries = new Map<string, CacheEntry<V>>();
  private readonly maxEntries: number;
  private readonly maxEntryBytes: number;
  private readonly maxTotalBytes: number;
  private readonly measureBytes: (key: string, value: V) => number;
  private currentBytes = 0;

  constructor(options: BoundedQueryCacheOptions<V> = {}) {
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
    this.maxEntryBytes = options.maxEntryBytes ?? DEFAULT_MAX_ENTRY_BYTES;
    this.maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
    this.measureBytes = options.measureBytes ?? estimateQueryEntryBytes;
  }

  get size(): number {
    return this.entries.size;
  }

  get totalBytes(): number {
    return this.currentBytes;
  }

  get(key: string): V | undefined {
    const entry = this.entries.get(key);
    if (entry === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V): boolean {
    const bytes = this.measureBytes(key, value);
    this.delete(key);
    if (
      this.maxEntries <= 0 ||
      bytes > this.maxEntryBytes ||
      bytes > this.maxTotalBytes
    ) {
      return false;
    }
    while (
      this.entries.size > 0 &&
      (this.entries.size >= this.maxEntries ||
        this.currentBytes + bytes > this.maxTotalBytes)
    ) {
      const oldestKey = this.entries.keys().next().value as string;
      this.delete(oldestKey);
    }
    this.entries.set(key, { value, bytes });
    this.currentBytes += bytes;
    return true;
  }

  delete(key: string): boolean {
    const existing = this.entries.get(key);
    if (existing === undefined) return false;
    this.entries.delete(key);
    this.currentBytes -= existing.bytes;
    return true;
  }

  clear(): void {
    this.entries.clear();
    this.currentBytes = 0;
  }
}
