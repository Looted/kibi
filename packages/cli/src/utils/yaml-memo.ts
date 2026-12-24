import { parseYaml } from "./yaml-frontmatter.js";

/**
 * A check reads the same few large documents (the symbol manifest, the
 * relationship shards, entity front matter) several times, once for each
 * rule that needs them. The result of parsing a text depends on nothing but
 * that text, so each distinct text is parsed once and every caller receives
 * its own copy, which it may change freely.
 */
const MIN_MEMO_CHARS = 2048;
/** Characters of source text kept at most, so a long-lived process stays small. */
const MAX_MEMO_CHARS = 32 * 1024 * 1024;

const parsed = new Map<string, unknown>();
let memoChars = 0;

export function loadYamlMemo(text: string): unknown {
  if (text.length < MIN_MEMO_CHARS) return parseYaml(text);
  if (parsed.has(text)) {
    const hit = parsed.get(text);
    // Refresh the entry so the oldest one is the first to go.
    parsed.delete(text);
    parsed.set(text, hit);
    return structuredClone(hit);
  }
  // A throw (malformed YAML) is not remembered: it parses again and throws
  // the same error.
  const value = parseYaml(text);
  if (text.length <= MAX_MEMO_CHARS) {
    for (const oldest of parsed.keys()) {
      if (memoChars + text.length <= MAX_MEMO_CHARS) break;
      parsed.delete(oldest);
      memoChars -= oldest.length;
    }
    parsed.set(text, value);
    memoChars += text.length;
    return structuredClone(value);
  }
  return value;
}

/** Forget every memoized parse (tests only). */
export function clearYamlMemo(): void {
  parsed.clear();
  memoChars = 0;
}
