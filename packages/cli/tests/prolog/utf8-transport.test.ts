/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrologProcess } from "../../src/prolog";
import { utf8ChunkDecoder } from "../../src/prolog/utf8-transport";

const TEXT = "§3 ¶2 – zażółć 漢字";

describe("Prolog text transport under a non-UTF-8 locale", () => {
  const saved = {
    LC_ALL: process.env.LC_ALL,
    LANG: process.env.LANG,
    LC_CTYPE: process.env.LC_CTYPE,
  };
  let prolog: PrologProcess | null = null;

  beforeEach(() => {
    process.env.LC_ALL = "C";
    process.env.LANG = "C";
    process.env.LC_CTYPE = "C";
  });

  afterEach(async () => {
    await prolog?.terminate();
    prolog = null;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  for (const oneShot of [false, true]) {
    test(`${oneShot ? "one-shot" : "interactive"} queries keep non-ASCII characters both ways`, async () => {
      prolog = new PrologProcess({ oneShot });
      if (!oneShot) await prolog.start();

      const result = await prolog.query(
        `X = '${TEXT}', atom_codes(X, Codes), length(Codes, Length)`,
      );

      expect(result.success).toBe(true);
      expect(result.bindings.X).toBe(`'${TEXT}'`);
      expect(result.bindings.Length).toBe(String([...TEXT].length));
      expect(result.bindings.X).not.toContain("�");
    });

    test(`${oneShot ? "one-shot" : "interactive"} queries reach a file whose name is non-ASCII`, async () => {
      const dir = mkdtempSync(join(tmpdir(), "kibi-utf8-name-"));
      try {
        const file = join(dir, "ünï 漢字.ts");
        writeFileSync(file, "x");
        prolog = new PrologProcess({ oneShot });
        if (!oneShot) await prolog.start();
        const result = await prolog.query(
          `exists_file('${file}'), size_file('${file}', Size)`,
        );
        expect(result.error).toBeUndefined();
        expect(result.success).toBe(true);
        expect(result.bindings.Size).toBe("1");
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }
});

describe("Prolog start in a directory whose name is not ASCII under a non-UTF-8 locale", () => {
  const saved = {
    LC_ALL: process.env.LC_ALL,
    LANG: process.env.LANG,
    LC_CTYPE: process.env.LC_CTYPE,
  };
  const startDirectory = process.cwd();
  let prolog: PrologProcess | null = null;

  afterEach(async () => {
    await prolog?.terminate();
    prolog = null;
    process.chdir(startDirectory);
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  for (const locale of [undefined, "C"]) {
    for (const oneShot of [false, true]) {
      test(`${oneShot ? "one-shot" : "interactive"} queries run with ${locale === undefined ? "no locale set" : `LC_ALL=${locale}`}`, async () => {
        const dir = mkdtempSync(join(tmpdir(), "kibi ąę "));
        try {
          process.chdir(dir);
          for (const key of Object.keys(saved)) delete process.env[key];
          if (locale !== undefined) process.env.LC_ALL = locale;
          prolog = new PrologProcess({ oneShot });
          if (!oneShot) await prolog.start();
          const result = await prolog.query("X = ok");
          expect(result.error).toBeUndefined();
          expect(result.bindings.X).toBe("ok");
        } finally {
          process.chdir(startDirectory);
          rmSync(dir, { recursive: true, force: true });
        }
      });
    }
  }
});

describe("utf8ChunkDecoder", () => {
  test("keeps a character split across two chunks whole", () => {
    const bytes = Buffer.from("a§b", "utf8");
    const decode = utf8ChunkDecoder();
    expect(decode(bytes.subarray(0, 2)) + decode(bytes.subarray(2))).toBe(
      "a§b",
    );
  });
});
