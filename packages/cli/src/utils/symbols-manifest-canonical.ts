import { COARSE_GRANULARITY_REASONS } from "../public/symbol-granularity.js";
import { parseYaml, stringifyYaml } from "./yaml-frontmatter.js";

export const SYMBOLS_MANIFEST_COMMENT_BLOCK = `# symbols.yaml
# AUTHORED fields (edit freely):
#   id, title, sourceFile, links, status, tags, owner, priority
# Coordinates are derived from source by every \`kibi sync\` into the
# gitignored symbol-coordinates.yaml; they are never authored or committed.
#
# Coordinate refresh granularity gate:
#   The AST extractor locates per-declaration spans for code files. When it
#   cannot find a declaration, a title-match or whole-file coarse span is
#   published ONLY for symbols that declare a coarse granularity_reason
#   (${COARSE_GRANULARITY_REASONS.join(", ")}).
#   A symbol without granularity_reason whose extraction misses gets no
#   coordinate entry at all and is reported as failed; add symbol_role and
#   granularity_reason to opt it into the coarse fallback.
`;

/** Fields derived from source, which the authored manifest never holds. */
const GENERATED_MANIFEST_FIELDS = new Set<string>([
  "sourceLine",
  "sourceColumn",
  "sourceEndLine",
  "sourceEndColumn",
  "coordinatesGeneratedAt",
  // Transient refresh outcome from the coordinate enricher; never authored.
  "coordinateRefreshFailure",
]);

/** A manifest entry without its derived fields. */
export function withoutGeneratedFields(entry: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(entry).filter(
      ([field]) => !GENERATED_MANIFEST_FIELDS.has(field),
    ),
  );
}

/** The text of a parsed manifest in the layout `kibi sync` writes. */
export function serializeSymbolsManifest(
  parsed: object,
  dump: typeof stringifyYaml = stringifyYaml,
): string {
  // rationale: these options restate stringifyYaml's defaults for any other
  // dumper a caller injects, so leaving them out writes the same text.
  // Stryker disable next-line ObjectLiteral
  const dumped = dump(parsed, { lineWidth: -1, noRefs: true, sortKeys: false });
  return `${SYMBOLS_MANIFEST_COMMENT_BLOCK}${dumped}`;
}

/**
 * The canonical text of a manifest, or null when the content is not one (not
 * YAML, or without a `symbols` list). An empty manifest has nothing to
 * normalize, so it is canonical as it stands.
 */
function canonicalSymbolsManifest(content: string): string | null {
  let parsed: unknown;
  try {
    parsed = parseYaml(content);
  } catch {
    // Text that is not YAML leaves nothing parsed, so it is no manifest.
  }
  const symbols = (parsed as { symbols?: unknown } | null | undefined)?.symbols;
  if (!Array.isArray(symbols)) return null;
  if (symbols.length === 0) return content;
  return serializeSymbolsManifest({
    ...(parsed as object),
    // Coordinate refresh reads an entry that is not a mapping as an empty one.
    symbols: symbols.map((entry) =>
      withoutGeneratedFields(
        typeof entry === "object" && entry !== null && !Array.isArray(entry)
          ? entry
          : {},
      ),
    ),
  });
}

/** Whether a manifest differs, byte for byte, from its canonical layout. */
export function symbolsManifestDrift(content: string | Buffer): boolean {
  const text = content.toString("utf8");
  const canonical = canonicalSymbolsManifest(text);
  return (
    canonical !== null && !Buffer.from(canonical).equals(Buffer.from(content))
  );
}

/**
 * What a writer of the symbols manifest stores. A new manifest, and one that
 * was canonical before the write, is written canonically, so the commit gate
 * accepts it. One that already drifted keeps its authored layout: rewriting it
 * would drop its comments and restate timestamps nobody changed.
 */
export function keepCanonicalManifest(
  before: string | undefined,
  after: string,
): string {
  if (before !== undefined && symbolsManifestDrift(before)) return after;
  // An empty manifest is left as the writer rendered it.
  return canonicalSymbolsManifest(after) ?? after;
}
