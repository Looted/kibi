/**
 * Whether this process has run the plugin through OpenCode's v1 `server`
 * entry. A host may load both entries in one process (OpenCode 1.19 and Kilo
 * do); the v2 setup uses this to leave guidance and guards to the v1 hooks
 * when they are there. The mark is on `globalThis` because the two entries
 * need not come from one module instance: Kilo installs a plugin array entry
 * twice and loads `server` from one copy and `setup` from the other.
 */
const V1_LOADED = Symbol.for("@getkibi/opencode.v1-loaded");

const marks = globalThis as { [V1_LOADED]?: boolean };

export function markV1Loaded(): void {
  marks[V1_LOADED] = true;
}

export function isV1Loaded(): boolean {
  return marks[V1_LOADED] === true;
}

/** Forgets a mark, for a caller that ran the plugin itself (the v2 setup) and tests. */
export function resetV1Loaded(): void {
  marks[V1_LOADED] = false;
}
