/**
 * Whether this process has run the plugin through OpenCode's v1 `server`
 * entry. OpenCode 1.19 loads both entries in one process; the v2 setup uses
 * this to leave guidance and guards to the v1 hooks when they are there.
 */
let v1Loaded = false;

export function markV1Loaded(): void {
  v1Loaded = true;
}

export function isV1Loaded(): boolean {
  return v1Loaded;
}

/** Forgets a mark, for a caller that ran the plugin itself (the v2 setup) and tests. */
export function resetV1Loaded(): void {
  v1Loaded = false;
}
