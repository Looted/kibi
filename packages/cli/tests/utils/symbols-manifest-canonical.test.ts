import { describe, expect, test } from "bun:test";
import {
  SYMBOLS_MANIFEST_COMMENT_BLOCK,
  keepCanonicalManifest,
  serializeSymbolsManifest,
  symbolsManifestDrift,
  withoutGeneratedFields,
} from "../../src/utils/symbols-manifest-canonical.js";

const canonical = (body: string) => `${SYMBOLS_MANIFEST_COMMENT_BLOCK}${body}`;
const ONE = "symbols:\n  - id: SYM-a\n    title: 'a: b'\n";
const QUOTED = 'symbols:\n  - id: SYM-a\n    title: "a: b"\n';

describe("the canonical symbols manifest", () => {
  test("names the coarse granularity reasons in its header", () => {
    expect(SYMBOLS_MANIFEST_COMMENT_BLOCK).toStartWith("# symbols.yaml\n");
    expect(SYMBOLS_MANIFEST_COMMENT_BLOCK).toContain(
      "(config-artifact, module-level-behavior, extractor-miss, test-suite).",
    );
  });

  test("drops only the derived fields of an entry", () => {
    expect(
      withoutGeneratedFields({
        id: "SYM-a",
        sourceLine: 1,
        sourceColumn: 2,
        sourceEndLine: 3,
        sourceEndColumn: 4,
        coordinatesGeneratedAt: "now",
        coordinateRefreshFailure: "missed",
        title: "a",
      }),
    ).toStrictEqual({ id: "SYM-a", title: "a" });
  });

  test("writes the header and never folds or aliases a value", () => {
    const shared = { kind: "agent" };
    const long = "word ".repeat(40).trim();
    expect(
      serializeSymbolsManifest({
        symbols: [{ title: long, origin: shared }, { origin: shared }],
      }),
    ).toBe(
      canonical(
        `symbols:\n  - title: ${long}\n    origin:\n      kind: agent\n  - origin:\n      kind: agent\n`,
      ),
    );
  });

  test("finds drift in a header, a comment, a quoting style and a derived field", () => {
    expect(symbolsManifestDrift(canonical(ONE))).toBe(false);
    expect(symbolsManifestDrift(Buffer.from(canonical(ONE)))).toBe(false);
    expect(symbolsManifestDrift(ONE)).toBe(true);
    expect(symbolsManifestDrift(canonical(QUOTED))).toBe(true);
    expect(symbolsManifestDrift(`${canonical(ONE)}# note\n`)).toBe(true);
    expect(symbolsManifestDrift(canonical(`${ONE}    sourceLine: 3\n`))).toBe(
      true,
    );
    expect(symbolsManifestDrift(canonical("symbols:\n  - plain\n"))).toBe(true);
    expect(symbolsManifestDrift(canonical("symbols:\n  - - a\n"))).toBe(true);
    expect(symbolsManifestDrift(canonical("symbols:\n  -\n"))).toBe(true);
    expect(symbolsManifestDrift(canonical("symbols:\n  - {}\n"))).toBe(false);
  });

  test("counts bytes, so an invalid encoding is drift", () => {
    const bytes = Buffer.concat([
      Buffer.from(canonical("symbols:\n  - id: SYM-a")),
      Buffer.from([0xff, 0x0a]),
    ]);
    expect(symbolsManifestDrift(bytes)).toBe(true);
  });

  test("has nothing to say about an empty manifest or a file that is none", () => {
    for (const content of [
      "symbols: []\n",
      "# mine\nsymbols: []\n",
      "",
      "other: 1\n",
      "symbols: nope\n",
      ": [\n",
    ])
      expect(symbolsManifestDrift(content)).toBe(false);
  });
});

describe("what a writer stores", () => {
  test("a new or canonical manifest is written canonically", () => {
    expect(keepCanonicalManifest(undefined, QUOTED)).toBe(canonical(ONE));
    expect(keepCanonicalManifest(canonical(ONE), canonical(QUOTED))).toBe(
      canonical(ONE),
    );
    expect(keepCanonicalManifest("symbols: []\n", QUOTED)).toBe(canonical(ONE));
  });

  test("a manifest that already drifted keeps its authored layout", () => {
    const after = `# kept\n${QUOTED}`;
    expect(keepCanonicalManifest(`# kept\n${ONE}`, after)).toBe(after);
  });

  test("an entry that is not a mapping is written as an empty one", () => {
    for (const entry of ["plain", "- a", ""])
      expect(keepCanonicalManifest(undefined, `symbols:\n  - ${entry}\n`)).toBe(
        canonical("symbols:\n  - {}\n"),
      );
  });

  test("a result that is no manifest is stored as rendered", () => {
    expect(keepCanonicalManifest(undefined, "other: 1\n")).toBe("other: 1\n");
    expect(keepCanonicalManifest(undefined, "symbols: []\n")).toBe(
      "symbols: []\n",
    );
  });
});
